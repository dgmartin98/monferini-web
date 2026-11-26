using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal sealed record ContractPartyInput(int ContactId, ContractPartyRole? Role);

internal sealed record ContractInput(int PropertyId, DateOnly? StartDate, DateOnly? EndDate, decimal? MonthlyRent,
    Currency? Currency, RentalContractStatus? Status, string? Notes, ContractPartyInput?[]? Parties)
{
    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();
        if (PropertyId <= 0) errors["propertyId"] = ["Seleccioná un inmueble."];
        if (StartDate is null || EndDate is null || EndDate < StartDate)
            errors["dates"] = ["Ingresá una fecha de fin igual o posterior a la de inicio."];
        if (MonthlyRent is null or <= 0 || !PropertyValidation.ValidDecimal(MonthlyRent))
            errors["monthlyRent"] = ["Ingresá un monto mensual mayor a cero con hasta dos decimales."];
        if (Currency is null) errors["currency"] = ["Elegí la moneda."];
        if (Status is null) errors["status"] = ["Elegí el estado."];
        if (Parties?.Any(party => party is null || party.Role is null || party.ContactId <= 0) == true)
            errors["parties"] = ["Cada parte debe tener un contacto y un rol válidos."];
        return errors;
    }
}

internal sealed record ContractPartyResponse(int ContactId, string Name, ContractPartyRole Role);

internal sealed record ContractResponse(int RentalContractId, int PropertyId, string Address, string? AddressComplement,
    DateOnly StartDate, DateOnly EndDate, decimal MonthlyRent, Currency Currency, RentalContractStatus Status,
    string? Notes, ContractPartyResponse[] Parties, decimal? CurrentMonthlyRent, bool HasRentAdjustments, DateTimeOffset? ArchivedAt, string? ArchiveReason)
{
    public static ContractResponse From(RentalContract row, decimal? currentRent = null, bool hasAdjustments = false) =>
        new(row.RentalContractId, row.PropertyId, row.Property.Address, row.Property.AddressComplement,
            row.StartDate, row.EndDate, row.MonthlyRent, row.Currency, row.Status, row.Notes,
            row.Parties.OrderBy(party => party.Role).ThenBy(party => party.Contact.Name)
                .Select(party => new ContractPartyResponse(party.ContactId, party.Contact.Name, party.Role)).ToArray(),
            currentRent, hasAdjustments, row.ArchivedAt, row.ArchiveReason);
}

internal static class RentalContractEndpoints
{
    public static void MapRentalContracts(this WebApplication app)
    {
        var routes = app.MapGroup("/api/rental-contracts");
        routes.MapGet("", async (ContactsDb db, CancellationToken cancellation) =>
        {
            var rows = await WithDetails(db.Set<RentalContract>().AsNoTracking())
                .OrderByDescending(row => row.StartDate).ThenByDescending(row => row.RentalContractId)
                .ToListAsync(cancellation);
            return rows.Select(row => ContractResponse.From(row));
        });

        routes.MapGet("/{id:int}", async Task<IResult> (int id, ContactsDb db, CancellationToken cancellation) =>
        {
            var row = await WithDetails(db.Set<RentalContract>().AsNoTracking())
                .SingleOrDefaultAsync(row => row.RentalContractId == id, cancellation);
            return row is null ? Results.NotFound() : Results.Ok(await WithRentState(row, db, cancellation));
        });

        routes.MapPost("", (ContractInput input, ContactsDb db, CancellationToken cancellation) =>
            Save(null, input, db, cancellation));
        routes.MapPut("/{id:int}", (int id, ContractInput input, ContactsDb db, CancellationToken cancellation) =>
            Save(id, input, db, cancellation));
    }

    private static IQueryable<RentalContract> WithDetails(IQueryable<RentalContract> rows) =>
        rows.Include(row => row.Property).Include(row => row.Parties).ThenInclude(party => party.Contact);

    // Contract edits and adjustment writes take the same lock before reading the rent base.
    internal static IQueryable<RentalContract> LockContract(ContactsDb db, int id) =>
        db.Set<RentalContract>().FromSqlInterpolated(
            $"SELECT * FROM [RentalContracts] WITH (UPDLOCK) WHERE [RentalContractId] = {id}");

    private static async Task<ContractResponse> WithRentState(RentalContract row, ContactsDb db, CancellationToken cancellation)
    {
        var today = BusinessDate.Today();
        var history = await ContractRentAdjustmentEndpoints.History(db, row.RentalContractId)
            .Select(adjustment => new { adjustment.EffectiveDate, adjustment.NewMonthlyRent, adjustment.ArchivedAt }).ToListAsync(cancellation);
        var currentRent = history.FirstOrDefault(adjustment => adjustment.ArchivedAt == null && adjustment.EffectiveDate <= today)?.NewMonthlyRent;
        return ContractResponse.From(row, currentRent ?? row.MonthlyRent, history.Count > 0);
    }

    private static async Task<IResult> Save(int? id, ContractInput input, ContactsDb db, CancellationToken cancellation)
    {
        var errors = input.Validate();
        if (errors.Count > 0) return Results.ValidationProblem(errors);

        var requested = (input.Parties ?? []).Select(party => (party!.ContactId, Role: party.Role!.Value)).ToHashSet();
        var contactIds = requested.Select(party => party.ContactId).Distinct().ToArray();
        var contacts = await db.Contacts.Where(contact => contactIds.Contains(contact.ContactId))
            .ToDictionaryAsync(contact => contact.ContactId, cancellation);
        var property = await db.Set<Property>().FindAsync([input.PropertyId], cancellation);
        if (property is null) errors["propertyId"] = ["Seleccioná un inmueble existente."];
        if (contacts.Count != contactIds.Length) errors["parties"] = ["Seleccioná contactos existentes."];
        if (errors.Count > 0) return Results.ValidationProblem(errors);

        await using var transaction = await db.Database.BeginTransactionAsync(cancellation);
        var contracts = db.Set<RentalContract>();
        var row = id is null ? new RentalContract() :
            await WithDetails(LockContract(db, id.Value)).SingleOrDefaultAsync(cancellation);
        if (row is null) return Results.NotFound();
        if (row.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        if ((property!.ArchivedAt.HasValue && row.PropertyId != input.PropertyId) ||
            requested.Any(party => contacts[party.ContactId].ArchivedAt.HasValue &&
                !row.Parties.Any(existing => existing.ContactId == party.ContactId && existing.Role == party.Role)))
            return Results.Conflict(new { detail = "Elegí inmuebles y contactos sin archivar para los nuevos vínculos." });
        if (id.HasValue && (row.MonthlyRent != input.MonthlyRent || row.Currency != input.Currency) &&
            await ContractRentAdjustmentEndpoints.History(db, id.Value).AnyAsync(cancellation))
        {
            errors["monthlyRent"] = ["El monto inicial y la moneda se conservan cuando hay aumentos registrados."];
            return Results.ValidationProblem(errors);
        }

        row.Property = property!;
        row.PropertyId = input.PropertyId;
        row.StartDate = input.StartDate!.Value;
        row.EndDate = input.EndDate!.Value;
        row.MonthlyRent = input.MonthlyRent!.Value;
        row.Currency = input.Currency!.Value;
        row.Status = input.Status!.Value;
        row.Notes = PropertyValidation.Clean(input.Notes);

        foreach (var party in row.Parties.ToArray())
        {
            if (!requested.Remove((party.ContactId, party.Role))) row.Parties.Remove(party);
        }
        foreach (var (contactId, role) in requested)
            row.Parties.Add(new ContractParty { ContactId = contactId, Contact = contacts[contactId], Role = role });

        if (id is null) contracts.Add(row);
        await db.SaveChangesAsync(cancellation);
        var response = await WithRentState(row, db, cancellation);
        await transaction.CommitAsync(cancellation);

        return id is null ? Results.Created($"/api/rental-contracts/{row.RentalContractId}", response) : Results.Ok(response);
    }
}
