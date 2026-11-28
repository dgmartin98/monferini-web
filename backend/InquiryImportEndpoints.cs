using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal sealed record ImportedInquiryRow(string? ContactName, string? Phone, string? Email, string? Message,
    DateTimeOffset? ReceivedAt, int? ContactId, bool CreateContact, RoleCode? ContactRoleCode, int? OperationId,
    Dictionary<string, string?> OriginalData);
internal sealed record InquiryImportRequest(List<ImportedInquiryRow>? Rows);

internal static class InquiryImportEndpoints
{
    public static void MapInquiryImport(this WebApplication app)
    {
        var routes = app.MapGroup("/api/inquiry-import");
        routes.MapPost("/preview", Preview);
        routes.MapPost("/commit", Commit);
    }

    private static async Task<IResult> Preview(HttpRequest request, CancellationToken ct)
    {
        var form = await request.ReadFormAsync(ct);
        var file = form.Files.GetFile("file");
        if (file is null || file.Length == 0) return Invalid("file", "Seleccioná un archivo Excel .xlsx.");
        if (file.Length > 10 * 1024 * 1024) return Invalid("file", "El archivo no puede superar 10 MB.");
        if (!Path.GetExtension(file.FileName).Equals(".xlsx", StringComparison.OrdinalIgnoreCase))
            return Invalid("file", "El formato admitido es Excel .xlsx.");
        try
        {
            await using var stream = file.OpenReadStream();
            var (headers, rows) = ExcelSheetReader.Read(stream);
            return Results.Ok(new { Headers = headers, Rows = rows });
        }
        catch (InvalidDataException error) { return Invalid("file", error.Message); }
        catch (System.Xml.XmlException) { return Invalid("file", "El archivo Excel está dañado o no se pudo leer."); }
        catch (InvalidOperationException) { return Invalid("file", "El archivo Excel está dañado o no se pudo leer."); }
    }

    private static async Task<IResult> Commit(InquiryImportRequest input, ContactsDb db, CancellationToken ct)
    {
        if (input.Rows is not { Count: > 0 and <= 5000 }) return Invalid("rows", "La importación debe contener entre 1 y 5000 filas.");
        var errors = new Dictionary<string, string[]>();
        for (var index = 0; index < input.Rows.Count; index++)
        {
            var row = input.Rows[index];
            var name = Clean(row.ContactName);
            var originalLength = JsonSerializer.Serialize(row.OriginalData).Length;
            if ((row.ContactId is null) == !row.CreateContact)
                errors[$"rows[{index}].contactId"] = ["Elegí un contacto existente o confirmá crear uno nuevo."];
            if (row.CreateContact && name is null) errors[$"rows[{index}].contactName"] = ["Para crear un contacto, asigná una columna de nombre y verificá que esta fila tenga un valor."];
            if (row.CreateContact && row.ContactRoleCode is null) errors[$"rows[{index}].contactRoleCode"] = ["Elegí el rol del contacto nuevo."];
            if (name is { Length: > 200 } || Clean(row.Phone) is { Length: > 100 } || Clean(row.Email) is { Length: > 254 } || Clean(row.Message) is { Length: > 4000 })
                errors[$"rows[{index}]"] = ["Revisá el nombre, teléfono, correo y mensaje; uno supera el máximo admitido."];
            if (row.OriginalData is null || originalLength > 20000) errors[$"rows[{index}].originalData"] = ["La fila original supera el tamaño admitido."];
        }
        if (errors.Count > 0) return Results.ValidationProblem(errors);

        var existingContactIds = input.Rows.Where(row => row.ContactId.HasValue).Select(row => row.ContactId!.Value).Distinct().ToArray();
        var contacts = await db.Contacts.Include(row => row.Roles).Where(row => existingContactIds.Contains(row.ContactId)).ToDictionaryAsync(row => row.ContactId, ct);
        if (contacts.Count != existingContactIds.Length) return Invalid("rows", "Uno de los contactos seleccionados ya no está disponible. Actualizá la vista previa.");
        var operationIds = input.Rows.Where(row => row.OperationId.HasValue).Select(row => row.OperationId!.Value).Distinct().ToArray();
        if (operationIds.Length > 0 && await db.Set<PropertyOperation>().CountAsync(row => operationIds.Contains(row.OperationId) && row.ArchivedAt == null, ct) != operationIds.Length)
            return Invalid("rows", "Una operación seleccionada ya no está disponible. Actualizá la vista previa.");

        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var now = DateTimeOffset.UtcNow;
        var imported = new List<Inquiry>();
        foreach (var row in input.Rows)
        {
            Contact contact;
            if (row.ContactId is int contactId) contact = contacts[contactId];
            else
            {
                contact = new Contact { Name = Clean(row.ContactName)!, Phone = Clean(row.Phone), Email = Clean(row.Email), CreatedAt = now, UpdatedAt = now };
                contact.Roles.Add(new ContactRole { RoleCode = row.ContactRoleCode!.Value });
                db.Contacts.Add(contact);
            }
            imported.Add(new Inquiry
            {
                Contact = contact,
                OperationId = row.OperationId,
                ReceivedAt = row.ReceivedAt ?? now,
                Channel = InquiryChannel.Portal,
                Message = Clean(row.Message),
                Status = InquiryStatus.Open,
                ImportSourceData = JsonSerializer.Serialize(row.OriginalData)
            });
        }
        db.AddRange(imported);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Ok(new { Imported = imported.Count, CreatedContacts = input.Rows.Count(row => row.CreateContact) });
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    private static IResult Invalid(string field, string message) => Results.ValidationProblem(new Dictionary<string, string[]> { [field] = [message] });
}
