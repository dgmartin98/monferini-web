using Microsoft.EntityFrameworkCore;
using Monferini;

var builder = WebApplication.CreateBuilder(args);
var connection = builder.Configuration.GetConnectionString("Monferini")
    ?? throw new InvalidOperationException("Configurá ConnectionStrings:Monferini antes de iniciar la API.");
builder.Services.AddDbContext<ContactsDb>(options => options.UseSqlServer(connection));
builder.AddCrmAccounts();

builder.Services.ConfigureHttpJsonOptions(options => options.SerializerOptions.Converters.Add(
    new System.Text.Json.Serialization.JsonStringEnumConverter(allowIntegerValues: false)));

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.Use(async (context, next) =>
{
    var request = context.Request;
    if (request.Path.StartsWithSegments("/api") && !request.Path.StartsWithSegments("/api/session") &&
        !HttpMethods.IsGet(request.Method) && !HttpMethods.IsHead(request.Method) &&
        !context.User.IsInRole(nameof(CrmRole.Administrator)) && !context.User.IsInRole(nameof(CrmRole.Operator)))
    {
        context.Response.StatusCode = context.User.Identity?.IsAuthenticated == true ? 403 : 401;
        return;
    }
    await next(context);
});
var contacts = app.MapGroup("/api/contacts");

contacts.MapGet("", async (ContactsDb db, CancellationToken cancellation) =>
{
    var rows = await db.Contacts.AsNoTracking().Include(contact => contact.Roles)
        .OrderBy(contact => contact.Name).ThenBy(contact => contact.ContactId)
        .ToListAsync(cancellation);
    return rows.Select(ContactResponse.From);
});

contacts.MapGet("/{id:int}", async Task<IResult> (int id, ContactsDb db, CancellationToken cancellation) =>
{
    var contact = await db.Contacts.AsNoTracking().Include(contact => contact.Roles)
        .SingleOrDefaultAsync(contact => contact.ContactId == id, cancellation);
    return contact is null ? Results.NotFound() : Results.Ok(ContactResponse.From(contact));
});

contacts.MapPost("", async Task<IResult> (ContactInput input, ContactsDb db, CancellationToken cancellation) =>
{
    var errors = input.Validate();
    if (errors.Count > 0) return Results.ValidationProblem(errors);

    var contact = new Contact { Name = input.Name!.Trim(), CreatedAt = DateTimeOffset.UtcNow };
    input.Apply(contact);
    db.Contacts.Add(contact);
    await db.SaveChangesAsync(cancellation);
    return Results.Created($"/api/contacts/{contact.ContactId}", ContactResponse.From(contact));
});

contacts.MapPut("/{id:int}", async Task<IResult> (int id, ContactInput input, ContactsDb db, CancellationToken cancellation) =>
{
    var errors = input.Validate();
    if (errors.Count > 0) return Results.ValidationProblem(errors);

    var contact = await db.Contacts.Include(contact => contact.Roles)
        .SingleOrDefaultAsync(contact => contact.ContactId == id, cancellation);
    if (contact is null) return Results.NotFound();
    if (contact.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();

    input.Apply(contact);

    try
    {
        await db.SaveChangesAsync(cancellation);
    }
    catch (DbUpdateConcurrencyException)
    {
        return Results.Conflict(new { detail = "El contacto cambió mientras se guardaba. Volvé a abrirlo e intentá de nuevo." });
    }
    catch (DbUpdateException error) when (FinancialMovementEndpoints.IsContactConstraint(error, FinancialMovementModel.ContactRoleConstraint))
    {
        return Results.Conflict(new { detail = "Hay movimientos vinculados a un rol que intentaste quitar. Conservá ese rol o editá primero los movimientos asociados." });
    }

    return Results.Ok(ContactResponse.From(contact));
});

app.MapProperties();
app.MapRentalContracts();
app.MapRentalObligations();
app.MapContractRentAdjustments();
app.MapFinancialMovements();
app.MapInquiries();
app.MapInquiryImport();
app.MapCrmAccounts();
app.MapRecordArchives();
await CrmAccounts.Bootstrap(app);
app.Run();
