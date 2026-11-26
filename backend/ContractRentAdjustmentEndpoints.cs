using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal sealed record AdjustmentInput(DateOnly? EffectiveDate, decimal? IncreasePercentage, string? Notes);
internal sealed record AdjustmentPreview(DateOnly EffectiveDate, decimal PreviousMonthlyRent,
    decimal IncreasePercentage, decimal NewMonthlyRent, Currency Currency, int? PreviousAdjustmentId);
internal sealed record AdjustmentConfirmation(AdjustmentInput Input, AdjustmentPreview Preview);
internal sealed record AdjustmentNotes(string? Notes);

internal static class ContractRentAdjustmentEndpoints
{
    public static void MapContractRentAdjustments(this WebApplication app)
    {
        var routes = app.MapGroup("/api/rental-contracts/{contractId:int}/adjustments");
        routes.MapGet("", GetHistory);
        routes.MapPost("/preview", Preview);
        routes.MapPost("", Save);
        routes.MapPut("/{id:int}/notes", SaveNotes);
    }

    internal static IQueryable<ContractRentAdjustment> History(ContactsDb db, int contractId) =>
        db.Set<ContractRentAdjustment>().AsNoTracking().Where(row => row.RentalContractId == contractId)
            .OrderByDescending(row => row.EffectiveDate);

    private static async Task<IResult> SaveNotes(int contractId, int id, AdjustmentNotes input, ContactsDb db,
        CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var contract = await RentalContractEndpoints.LockContract(db, contractId).SingleOrDefaultAsync(ct);
        if (contract is null) return Results.NotFound();
        if (contract.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        var row = await db.Set<ContractRentAdjustment>().SingleOrDefaultAsync(value =>
            value.RentalContractId == contractId && value.AdjustmentId == id, ct);
        if (row is null) return Results.NotFound();
        if (row.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        row.Notes = PropertyValidation.Clean(input.Notes);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Ok(row);
    }

    private static async Task<IResult> GetHistory(int contractId, ContactsDb db, CancellationToken cancellation)
    {
        var contract = await db.Set<RentalContract>().AsNoTracking()
            .SingleOrDefaultAsync(row => row.RentalContractId == contractId, cancellation);
        if (contract is null) return Results.NotFound();

        var history = await History(db, contractId).ToArrayAsync(cancellation);
        var today = BusinessDate.Today();
        return Results.Ok(new
        {
            Today = today,
            contract.ArchivedAt,
            MonthlyRent = contract.MonthlyRent,
            CurrentMonthlyRent = history.FirstOrDefault(row => row.ArchivedAt == null && row.EffectiveDate <= today)?.NewMonthlyRent ?? contract.MonthlyRent,
            contract.Currency,
            Adjustments = history
        });
    }

    private static async Task<IResult> Preview(int contractId, AdjustmentInput input, ContactsDb db,
        CancellationToken cancellation)
    {
        var contract = await db.Set<RentalContract>().AsNoTracking()
            .SingleOrDefaultAsync(row => row.RentalContractId == contractId, cancellation);
        if (contract is null) return Results.NotFound();

        if (contract.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        var latest = await History(db, contractId).FirstOrDefaultAsync(row => row.ArchivedAt == null, cancellation);
        var (preview, error) = Calculate(contract, latest, input);
        return error ?? Results.Ok(preview);
    }

    private static async Task<IResult> Save(int contractId, AdjustmentConfirmation confirmation, ContactsDb db,
        CancellationToken cancellation)
    {
        if (confirmation.Input is null || confirmation.Preview is null)
            return Invalid("preview", "Calculá y revisá el aumento antes de guardarlo.");

        await using var transaction = await db.Database.BeginTransactionAsync(cancellation);
        var contract = await RentalContractEndpoints.LockContract(db, contractId).AsNoTracking()
            .SingleOrDefaultAsync(cancellation);
        if (contract is null) return Results.NotFound();

        if (contract.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        var latest = await History(db, contractId).FirstOrDefaultAsync(row => row.ArchivedAt == null, cancellation);
        var (preview, error) = Calculate(contract, latest, confirmation.Input);
        if (error is not null) return error;
        if (preview != confirmation.Preview)
            return Results.Conflict(new { detail = "El alquiler base cambió. Volvé a calcular el aumento." });

        var adjustment = new ContractRentAdjustment
        {
            RentalContractId = contractId,
            EffectiveDate = preview!.EffectiveDate,
            PreviousMonthlyRent = preview.PreviousMonthlyRent,
            IncreasePercentage = preview.IncreasePercentage,
            NewMonthlyRent = preview.NewMonthlyRent,
            Currency = preview.Currency,
            Notes = PropertyValidation.Clean(confirmation.Input.Notes)
        };
        db.Add(adjustment);
        await db.SaveChangesAsync(cancellation);
        await transaction.CommitAsync(cancellation);
        return Results.Json(adjustment, statusCode: StatusCodes.Status201Created);
    }

    private static (AdjustmentPreview? Preview, IResult? Error) Calculate(RentalContract contract,
        ContractRentAdjustment? latest, AdjustmentInput input)
    {
        if (input.EffectiveDate is not DateOnly date)
            return (null, Invalid("effectiveDate", "Ingresá la fecha de vigencia."));
        if (latest is not null && date <= latest.EffectiveDate)
            return (null, Invalid("effectiveDate", "La vigencia debe ser posterior a la del último aumento registrado."));
        if (input.IncreasePercentage is not decimal percentage || percentage <= 0 || percentage > 99999.9999m ||
            decimal.Round(percentage, 4) != percentage)
            return (null, Invalid("increasePercentage", "Ingresá un porcentaje mayor a cero y de hasta 99.999,9999, con hasta cuatro decimales."));

        var previousRent = latest?.NewMonthlyRent ?? contract.MonthlyRent;
        var newRent = decimal.Round(previousRent * (1 + percentage / 100), 2, MidpointRounding.AwayFromZero);
        if (!PropertyValidation.ValidDecimal(newRent))
            return (null, Invalid("increasePercentage", "El nuevo alquiler supera el importe máximo que se puede guardar."));

        return (new(date, previousRent, percentage, newRent, contract.Currency, latest?.AdjustmentId), null);
    }

    private static IResult Invalid(string field, string message) =>
        Results.ValidationProblem(new Dictionary<string, string[]> { [field] = [message] });
}
