using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal enum CrmRole { Administrator, Operator, ReadOnly }

internal sealed class CrmAccount
{
    public int CrmAccountId { get; set; }
    public string Username { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public CrmRole Role { get; set; }
    public bool Active { get; set; } = true;
    public Guid SessionVersion { get; set; } = Guid.NewGuid();
}

internal sealed record LoginInput(string? Username, string? Password);
internal sealed record AccountInput(string? Username, string? Password, CrmRole? Role, bool Active = true);

internal static class CrmAccounts
{
    internal const string Write = "CrmWrite";
    internal const string Admin = "CrmAdmin";

    public static void AddCrmAccounts(this WebApplicationBuilder builder)
    {
        builder.Services.AddScoped<IPasswordHasher<CrmAccount>, PasswordHasher<CrmAccount>>();
        builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
        {
            options.Cookie.Name = "MonferiniCrm.Session";
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
                ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
            options.ExpireTimeSpan = TimeSpan.FromHours(8);
            options.Events.OnRedirectToLogin = context => { context.Response.StatusCode = 401; return Task.CompletedTask; };
            options.Events.OnRedirectToAccessDenied = context => { context.Response.StatusCode = 403; return Task.CompletedTask; };
            options.Events.OnValidatePrincipal = async context =>
            {
                var id = AccountId(context.Principal!);
                var validVersion = Guid.TryParse(context.Principal!.FindFirstValue("crm-session"), out var version);
                var db = context.HttpContext.RequestServices.GetRequiredService<ContactsDb>();
                if (!validVersion || !await db.Set<CrmAccount>().AsNoTracking().AnyAsync(account =>
                    account.CrmAccountId == id && account.Active && account.SessionVersion == version,
                    context.HttpContext.RequestAborted)) context.RejectPrincipal();
            };
        });
        builder.Services.AddAuthorizationBuilder()
            .SetFallbackPolicy(new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build())
            .AddPolicy(Write, policy => policy.RequireRole(nameof(CrmRole.Administrator), nameof(CrmRole.Operator)))
            .AddPolicy(Admin, policy => policy.RequireRole(nameof(CrmRole.Administrator)));
        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = 429;
            Microsoft.AspNetCore.RateLimiting.RateLimiterOptionsExtensions.AddFixedWindowLimiter(options, "crm-login",
                limiter => { limiter.PermitLimit = 10; limiter.Window = TimeSpan.FromMinutes(1); });
        });
    }

    internal static int AccountId(ClaimsPrincipal principal) =>
        int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    public static async Task Bootstrap(WebApplication app)
    {
        var username = app.Configuration["CrmBootstrap:Username"];
        var password = app.Configuration["CrmBootstrap:Password"];
        if (username is null && password is null) return;
        if (!ValidUsername(username) || !ValidPassword(password))
            throw new InvalidOperationException("Configurá un usuario inicial válido y una contraseña de 12 a 128 caracteres.");
        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ContactsDb>();
        await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        if (!await db.Set<CrmAccount>().AnyAsync())
        {
            var account = new CrmAccount { Username = Normalize(username!), Role = CrmRole.Administrator };
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<CrmAccount>>();
            account.PasswordHash = hasher.HashPassword(account, password!);
            db.Add(account);
            await db.SaveChangesAsync();
        }
        await transaction.CommitAsync();
    }

    public static void MapCrmAccounts(this WebApplication app)
    {
        var routes = app.MapGroup("/api/session").RequireAuthorization();
        routes.MapPost("/login", async Task<IResult> (LoginInput input, HttpContext http, ContactsDb db,
            IPasswordHasher<CrmAccount> hasher, CancellationToken cancellation) =>
        {
            if (!ValidUsername(input.Username) || input.Password is null or { Length: > 128 }) return Results.Unauthorized();
            var username = Normalize(input.Username!);
            var account = await db.Set<CrmAccount>().SingleOrDefaultAsync(row => row.Active && row.Username == username, cancellation);
            if (account is null || hasher.VerifyHashedPassword(account, account.PasswordHash, input.Password) == PasswordVerificationResult.Failed)
                return Results.Unauthorized();
            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, account.CrmAccountId.ToString()),
                new Claim(ClaimTypes.Name, account.Username), new Claim(ClaimTypes.Role, account.Role.ToString()),
                new Claim("crm-session", account.SessionVersion.ToString())
            };
            await http.SignInAsync(new ClaimsPrincipal(new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme)));
            return Results.Ok(Summary(account));
        }).AllowAnonymous().RequireRateLimiting("crm-login");
        routes.MapGet("", (ClaimsPrincipal user) => Results.Ok(new
        {
            CrmAccountId = AccountId(user), Username = user.Identity!.Name, Role = user.FindFirstValue(ClaimTypes.Role)
        }));
        routes.MapPost("/logout", async (HttpContext http) => { await http.SignOutAsync(); return Results.NoContent(); });

        var users = app.MapGroup("/api/accounts").RequireAuthorization(Admin);
        users.MapGet("", async (ContactsDb db, CancellationToken ct) =>
            (await db.Set<CrmAccount>().AsNoTracking().OrderBy(row => row.Username).ToListAsync(ct)).Select(Summary));
        users.MapPost("", (AccountInput input, ClaimsPrincipal user, ContactsDb db, IPasswordHasher<CrmAccount> hasher,
            CancellationToken ct) => Save(null, input, user, db, hasher, ct));
        users.MapPut("/{id:int}", (int id, AccountInput input, ClaimsPrincipal user, ContactsDb db,
            IPasswordHasher<CrmAccount> hasher, CancellationToken ct) => Save(id, input, user, db, hasher, ct));
    }

    private static async Task<IResult> Save(int? id, AccountInput input, ClaimsPrincipal actor, ContactsDb db,
        IPasswordHasher<CrmAccount> hasher, CancellationToken ct)
    {
        if (!ValidUsername(input.Username) || input.Role is null || ((id is null || input.Password is not null) && !ValidPassword(input.Password)))
            return Results.BadRequest(new { detail = "Ingresá un usuario válido, un rol y, al crear o cambiar la clave, de 12 a 128 caracteres." });
        if (id == AccountId(actor) && (!input.Active || input.Role != CrmRole.Administrator))
            return Results.Conflict(new { detail = "No podés quitarte tu propio acceso de administrador." });

        var users = db.Set<CrmAccount>();
        await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        if (!await users.AnyAsync(row => row.CrmAccountId == AccountId(actor) && row.Active &&
            row.Role == CrmRole.Administrator, ct)) return Results.Forbid();
        var username = Normalize(input.Username!);
        var account = id is null ? new CrmAccount() : await users.FindAsync([id.Value], ct);
        if (account is null) return Results.NotFound();
        if (await users.AnyAsync(row => row.Username == username && row.CrmAccountId != account.CrmAccountId, ct))
            return Results.Conflict(new { detail = "El nombre de usuario ya existe." });
        account.Username = username;
        account.Role = input.Role.Value;
        account.Active = input.Active;
        account.SessionVersion = Guid.NewGuid();
        if (input.Password is not null) account.PasswordHash = hasher.HashPassword(account, input.Password);
        if (id is null) users.Add(account);
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException error) when (error.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 })
        { return Results.Conflict(new { detail = "El nombre de usuario ya existe." }); }
        await transaction.CommitAsync(ct);
        return Results.Ok(Summary(account));
    }

    private static object Summary(CrmAccount account) => new { account.CrmAccountId, account.Username, account.Role, account.Active };
    private static bool ValidUsername(string? value) => value?.Trim() is { Length: >= 3 and <= 64 } name &&
        name.All(character => char.IsAsciiLetterOrDigit(character) || character is '.' or '-' or '_');
    private static bool ValidPassword(string? value) => value is { Length: >= 12 and <= 128 };
    private static string Normalize(string value) => value.Trim().ToLowerInvariant();

    public static void Configure(ModelBuilder model)
    {
        var users = model.Entity<CrmAccount>();
        users.ToTable("CrmAccounts");
        users.Property(row => row.Username).HasMaxLength(64);
        users.HasIndex(row => row.Username).IsUnique();
        users.Property(row => row.Role).HasConversion<string>().HasMaxLength(16);
    }
}
