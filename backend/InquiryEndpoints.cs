using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal sealed record InquiryInput(int? ContactId, int? OperationId, DateTimeOffset? ReceivedAt,
    InquiryChannel? Channel, string? Message, InquiryStatus? Status, string? Notes);
internal sealed record InquiryResponse(int InquiryId, int ContactId, string ContactName, int? OperationId,
    string? OperationAddress, DateTimeOffset ReceivedAt, InquiryChannel Channel, string? Message,
    InquiryStatus Status, string? Notes, string? ImportSourceData, IReadOnlyList<FollowUpResponse> FollowUps)
{
    public static InquiryResponse From(Inquiry row) => new(row.InquiryId, row.ContactId, row.Contact.Name,
        row.OperationId, row.Operation?.Property.Address, row.ReceivedAt, row.Channel, row.Message, row.Status,
        row.Notes, row.ImportSourceData, row.FollowUps.OrderByDescending(item => item.DueAt).ThenByDescending(item => item.FollowUpId)
            .Select(FollowUpResponse.From).ToArray());
}

internal sealed record FollowUpInput(int? ContactId, int? InquiryId, FollowUpType? Type, string? Description,
    DateTimeOffset? DueAt, FollowUpStatus? Status, DateTimeOffset? CompletedAt, string? Notes);
internal sealed record FollowUpResponse(int FollowUpId, int ContactId, string ContactName, int? InquiryId,
    string? InquirySummary, FollowUpType Type, string Description, DateTimeOffset? DueAt,
    FollowUpStatus Status, DateTimeOffset? CompletedAt, string? Notes)
{
    public static FollowUpResponse From(FollowUp row) => new(row.FollowUpId, row.ContactId, row.Contact.Name,
        row.InquiryId, row.Inquiry is null ? null : $"Consulta #{row.Inquiry.InquiryId} · {row.Inquiry.Channel}",
        row.Type, row.Description, row.DueAt, row.Status, row.CompletedAt, row.Notes);
}

internal static class InquiryEndpoints
{
    public static void MapInquiries(this WebApplication app)
    {
        var inquiries = app.MapGroup("/api/inquiries");
        inquiries.MapGet("", ListInquiries);
        inquiries.MapGet("/{id:int}", async Task<IResult> (int id, ContactsDb db, CancellationToken ct) =>
        {
            var row = await InquiryQuery(db).SingleOrDefaultAsync(item => item.InquiryId == id, ct);
            return row is null ? Results.NotFound() : Results.Ok(InquiryResponse.From(row));
        });
        inquiries.MapPost("", (InquiryInput input, ContactsDb db, CancellationToken ct) => SaveInquiry(null, input, db, ct));
        inquiries.MapPut("/{id:int}", (int id, InquiryInput input, ContactsDb db, CancellationToken ct) => SaveInquiry(id, input, db, ct));

        var followUps = app.MapGroup("/api/follow-ups");
        followUps.MapGet("", ListFollowUps);
        followUps.MapGet("/{id:int}", async Task<IResult> (int id, ContactsDb db, CancellationToken ct) =>
        {
            var row = await FollowUpQuery(db).SingleOrDefaultAsync(item => item.FollowUpId == id, ct);
            return row is null ? Results.NotFound() : Results.Ok(FollowUpResponse.From(row));
        });
        followUps.MapPost("", (FollowUpInput input, ContactsDb db, CancellationToken ct) => SaveFollowUp(null, input, db, ct));
        followUps.MapPut("/{id:int}", (int id, FollowUpInput input, ContactsDb db, CancellationToken ct) => SaveFollowUp(id, input, db, ct));
    }

    private static IQueryable<Inquiry> InquiryQuery(ContactsDb db) => db.Set<Inquiry>().AsNoTracking()
        .Include(row => row.Contact).Include(row => row.Operation).ThenInclude(row => row!.Property)
        .Include(row => row.FollowUps).ThenInclude(row => row.Contact).Include(row => row.FollowUps).ThenInclude(row => row.Inquiry);

    private static IQueryable<FollowUp> FollowUpQuery(ContactsDb db) => db.Set<FollowUp>().AsNoTracking()
        .Include(row => row.Contact).Include(row => row.Inquiry);

    private static async Task<IResult> ListInquiries(ContactsDb db, CancellationToken ct, int? contactId,
        InquiryStatus? status, DateTimeOffset? from, DateTimeOffset? to)
    {
        if (from > to) return Invalid("dates", "La fecha final debe ser igual o posterior a la inicial.");
        var query = InquiryQuery(db);
        if (contactId is int contact) query = query.Where(row => row.ContactId == contact);
        if (status is InquiryStatus value) query = query.Where(row => row.Status == value);
        if (from is DateTimeOffset start) query = query.Where(row => row.ReceivedAt >= start);
        if (to is DateTimeOffset end) query = query.Where(row => row.ReceivedAt <= end);
        var rows = await query.OrderByDescending(row => row.ReceivedAt).ThenByDescending(row => row.InquiryId).ToListAsync(ct);
        return Results.Ok(rows.Select(InquiryResponse.From));
    }

    private static async Task<IResult> ListFollowUps(ContactsDb db, CancellationToken ct, int? contactId,
        FollowUpStatus? status, DateTimeOffset? from, DateTimeOffset? to)
    {
        if (from > to) return Invalid("dates", "La fecha final debe ser igual o posterior a la inicial.");
        var query = FollowUpQuery(db);
        if (contactId is int contact) query = query.Where(row => row.ContactId == contact);
        if (status is FollowUpStatus value) query = query.Where(row => row.Status == value);
        if (from is DateTimeOffset start) query = query.Where(row => row.DueAt >= start);
        if (to is DateTimeOffset end) query = query.Where(row => row.DueAt <= end);
        var rows = await query.OrderBy(row => row.DueAt).ThenBy(row => row.FollowUpId).ToListAsync(ct);
        return Results.Ok(rows.Select(FollowUpResponse.From));
    }

    private static async Task<IResult> SaveInquiry(int? id, InquiryInput input, ContactsDb db, CancellationToken ct)
    {
        var errors = new Dictionary<string, string[]>();
        if (input.ContactId is null or <= 0) errors["contactId"] = ["Seleccioná un contacto."];
        if (input.ReceivedAt is null) errors["receivedAt"] = ["Ingresá la fecha de recepción."];
        if (input.Channel is null) errors["channel"] = ["Seleccioná un canal."];
        if (input.Status is null) errors["status"] = ["Seleccioná un estado."];
        if (Clean(input.Message) is { Length: > 4000 }) errors["message"] = ["El mensaje admite hasta 4000 caracteres."];
        if (Clean(input.Notes) is { Length: > 2000 }) errors["notes"] = ["Las notas admiten hasta 2000 caracteres."];
        if (errors.Count > 0) return Results.ValidationProblem(errors);
        if (!await db.Contacts.AnyAsync(row => row.ContactId == input.ContactId, ct)) return Invalid("contactId", "El contacto no existe.");
        if (input.OperationId is int operationId && !await db.Set<PropertyOperation>().AnyAsync(row => row.OperationId == operationId, ct))
            return Invalid("operationId", "La operación seleccionada no existe.");

        var set = db.Set<Inquiry>();
        var row = id is null ? new Inquiry() : await set.SingleOrDefaultAsync(item => item.InquiryId == id, ct);
        if (row is null) return Results.NotFound();
        row.ContactId = input.ContactId!.Value;
        row.OperationId = input.OperationId;
        row.ReceivedAt = input.ReceivedAt!.Value;
        row.Channel = input.Channel!.Value;
        row.Message = Clean(input.Message);
        row.Status = input.Status!.Value;
        row.Notes = Clean(input.Notes);
        if (id is null) set.Add(row);
        await db.SaveChangesAsync(ct);
        var saved = await InquiryQuery(db).SingleAsync(item => item.InquiryId == row.InquiryId, ct);
        return id is null ? Results.Created($"/api/inquiries/{row.InquiryId}", InquiryResponse.From(saved)) : Results.Ok(InquiryResponse.From(saved));
    }

    private static async Task<IResult> SaveFollowUp(int? id, FollowUpInput input, ContactsDb db, CancellationToken ct)
    {
        var errors = new Dictionary<string, string[]>();
        if (input.ContactId is null or <= 0) errors["contactId"] = ["Seleccioná un contacto."];
        if (input.Type is null) errors["type"] = ["Seleccioná un tipo."];
        if (input.Status is null) errors["status"] = ["Seleccioná un estado."];
        var description = Clean(input.Description);
        if (description is null or { Length: > 500 }) errors["description"] = ["Ingresá una descripción de hasta 500 caracteres."];
        if (Clean(input.Notes) is { Length: > 2000 }) errors["notes"] = ["Las notas admiten hasta 2000 caracteres."];
        if (errors.Count > 0) return Results.ValidationProblem(errors);
        if (!await db.Contacts.AnyAsync(row => row.ContactId == input.ContactId, ct)) return Invalid("contactId", "El contacto no existe.");
        if (input.InquiryId is int inquiryId && !await db.Set<Inquiry>().AnyAsync(row => row.InquiryId == inquiryId && row.ContactId == input.ContactId, ct))
            return Invalid("inquiryId", "La consulta debe pertenecer al mismo contacto seleccionado.");

        var set = db.Set<FollowUp>();
        var row = id is null ? new FollowUp() : await set.SingleOrDefaultAsync(item => item.FollowUpId == id, ct);
        if (row is null) return Results.NotFound();
        row.ContactId = input.ContactId!.Value;
        row.InquiryId = input.InquiryId;
        row.Type = input.Type!.Value;
        row.Description = description!;
        row.DueAt = input.DueAt;
        row.Status = input.Status!.Value;
        row.CompletedAt = input.CompletedAt;
        row.Notes = Clean(input.Notes);
        if (row.Status == FollowUpStatus.Completed && row.CompletedAt is null) row.CompletedAt = DateTimeOffset.UtcNow;
        if (row.Status != FollowUpStatus.Completed) row.CompletedAt = input.CompletedAt;
        if (id is null) set.Add(row);
        await db.SaveChangesAsync(ct);
        var saved = await FollowUpQuery(db).SingleAsync(item => item.FollowUpId == row.FollowUpId, ct);
        return id is null ? Results.Created($"/api/follow-ups/{row.FollowUpId}", FollowUpResponse.From(saved)) : Results.Ok(FollowUpResponse.From(saved));
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    private static IResult Invalid(string field, string message) => Results.ValidationProblem(new Dictionary<string, string[]> { [field] = [message] });
}
