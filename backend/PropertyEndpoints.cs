using System.Data;
using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal static class PropertyEndpoints
{
    public static void MapProperties(this WebApplication app)
    {
        var group = app.MapGroup("/api/properties");

        group.MapGet("", async (ContactsDb db, CancellationToken cancellation) =>
        {
            var rows = await ReadProperties(db).OrderBy(row => row.Address).ThenBy(row => row.PropertyId)
                .ToListAsync(cancellation);
            return rows.Select(PropertyResponse.From);
        });

        group.MapGet("/{id:int}", async Task<IResult> (int id, ContactsDb db, CancellationToken cancellation) =>
        {
            var row = await ReadProperties(db).SingleOrDefaultAsync(row => row.PropertyId == id, cancellation);
            return row is null ? Results.NotFound() : Results.Ok(PropertyResponse.From(row));
        });

        group.MapPost("", (PropertyInput input, ContactsDb db, CancellationToken cancellation) =>
            SaveProperty(null, input, db, cancellation));
        group.MapPut("/{id:int}", (int id, PropertyInput input, ContactsDb db, CancellationToken cancellation) =>
            SaveProperty(id, input, db, cancellation));

        var operations = group.MapGroup("/{propertyId:int}/operations");
        operations.MapGet("/{id:int}", async Task<IResult> (int propertyId, int id, ContactsDb db, CancellationToken cancellation) =>
        {
            var row = await db.Set<PropertyOperation>().AsNoTracking()
                .SingleOrDefaultAsync(row => row.PropertyId == propertyId && row.OperationId == id, cancellation);
            return row is null ? Results.NotFound() : Results.Ok(row);
        });
        operations.MapPost("", (int propertyId, OperationInput input, ContactsDb db, CancellationToken cancellation) =>
            SaveOperation(propertyId, null, input, db, cancellation));
        operations.MapPut("/{id:int}", (int propertyId, int id, OperationInput input, ContactsDb db, CancellationToken cancellation) =>
            SaveOperation(propertyId, id, input, db, cancellation));
    }

    private static IQueryable<Property> ReadProperties(ContactsDb db) =>
        db.Set<Property>().AsNoTracking().Include(row => row.Owners).ThenInclude(row => row.Contact)
            .Include(row => row.Operations).AsSplitQuery();

    private static async Task<IResult> SaveProperty(int? id, PropertyInput input, ContactsDb db, CancellationToken cancellation)
    {
        var errors = input.Validate();
        if (errors.Count > 0) return Results.ValidationProblem(errors);

        var ownerIds = (input.OwnerIds ?? []).ToHashSet();
        var owners = await db.Contacts.Where(row => ownerIds.Contains(row.ContactId)).ToListAsync(cancellation);
        if (owners.Count != ownerIds.Count)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["ownerIds"] = ["Seleccioná contactos existentes."] });

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellation);
        var properties = db.Set<Property>();
        var property = id is null
            ? new Property()
            : await properties.Include(row => row.Owners).ThenInclude(row => row.Contact)
                .Include(row => row.Operations).AsSplitQuery().SingleOrDefaultAsync(row => row.PropertyId == id, cancellation);
        if (property is null) return Results.NotFound();
        if (property.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        if (owners.Any(owner => owner.ArchivedAt.HasValue && !property.Owners.Any(existing => existing.ContactId == owner.ContactId)))
            return Results.Conflict(new { detail = "Elegí propietarios sin archivar para los nuevos vínculos." });

        input.Apply(property);
        foreach (var existing in property.Owners.ToArray())
        {
            if (!ownerIds.Contains(existing.ContactId)) property.Owners.Remove(existing);
        }
        var existingIds = property.Owners.Select(row => row.ContactId).ToHashSet();
        foreach (var owner in owners.Where(row => !existingIds.Contains(row.ContactId)))
            property.Owners.Add(new PropertyContact { ContactId = owner.ContactId, Contact = owner, RelationshipType = RelationshipType.Owner });

        if (id is null) properties.Add(property);
        await db.SaveChangesAsync(cancellation);
        await transaction.CommitAsync(cancellation);

        var response = PropertyResponse.From(property);
        return id is null ? Results.Created($"/api/properties/{property.PropertyId}", response) : Results.Ok(response);
    }

    private static async Task<IResult> SaveOperation(int propertyId, int? id, OperationInput input, ContactsDb db,
        CancellationToken cancellation)
    {
        var errors = input.Validate();
        if (errors.Count > 0) return Results.ValidationProblem(errors);

        var operations = db.Set<PropertyOperation>();
        var property = await db.Set<Property>().FindAsync([propertyId], cancellation);
        if (property is null) return Results.NotFound();
        if (property.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        PropertyOperation operation;
        if (id is null)
        {
            operation = new PropertyOperation { PropertyId = propertyId, CreatedAt = DateTimeOffset.UtcNow };
            operations.Add(operation);
        }
        else
        {
            var existing = await operations.SingleOrDefaultAsync(row => row.PropertyId == propertyId && row.OperationId == id, cancellation);
            if (existing is null) return Results.NotFound();
            if (existing.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
            operation = existing;
        }

        input.Apply(operation);
        await db.SaveChangesAsync(cancellation);
        return id is null
            ? Results.Created($"/api/properties/{propertyId}/operations/{operation.OperationId}", operation)
            : Results.Ok(operation);
    }
}
