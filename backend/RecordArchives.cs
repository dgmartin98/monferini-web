using System.Security.Claims;
using Microsoft.EntityFrameworkCore;

namespace Monferini;

public interface IArchivedRecord
{
    DateTimeOffset? ArchivedAt { get; set; }
    int? ArchivedBy { get; set; }
    string? ArchiveReason { get; set; }
}

internal sealed record ArchiveInput(string? Reason);

internal static class RecordArchives
{
    public static void Configure(ModelBuilder model)
    {
        foreach (var entity in model.Model.GetEntityTypes().Where(entity => typeof(IArchivedRecord).IsAssignableFrom(entity.ClrType)).ToArray())
        {
            var builder = model.Entity(entity.ClrType);
            builder.Property(nameof(IArchivedRecord.ArchivedAt)).IsConcurrencyToken();
            builder.Property(nameof(IArchivedRecord.ArchiveReason)).HasMaxLength(500);
            builder.HasOne(typeof(CrmAccount)).WithMany().HasForeignKey(nameof(IArchivedRecord.ArchivedBy))
                .OnDelete(DeleteBehavior.Restrict);
        }
    }

    public static void MapRecordArchives(this WebApplication app) =>
        app.MapPost("/api/archives/{kind}/{id:int}", Archive).RequireAuthorization(CrmAccounts.Admin);

    internal static IResult AlreadyArchived() =>
        Results.Conflict(new { detail = "El registro está archivado o anulado." });

    private static async Task<IResult> Archive(string kind, int id, ArchiveInput input, ClaimsPrincipal user,
        ContactsDb db, CancellationToken ct)
    {
        var reason = PropertyValidation.Clean(input.Reason);
        if (reason is null or { Length: > 500 })
            return Results.BadRequest(new { detail = "Ingresá un motivo de hasta 500 caracteres." });

        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        IArchivedRecord? record;
        switch (kind)
        {
            case "contacts": record = await db.Contacts.FindAsync([id], ct); break;
            case "properties": record = await db.Set<Property>().FindAsync([id], ct); break;
            case "operations": record = await db.Set<PropertyOperation>().FindAsync([id], ct); break;
            case "contracts": record = await RentalContractEndpoints.LockContract(db, id).SingleOrDefaultAsync(ct); break;
            case "movements": record = await db.Set<FinancialMovement>().FindAsync([id], ct); break;
            case "obligations":
                var obligation = await RentalObligationEndpoints.LockObligation(db, id).Include(row => row.Payments).SingleOrDefaultAsync(ct);
                if (obligation?.Payments.Any(payment => payment.ArchivedAt == null) == true)
                    return Results.Conflict(new { detail = "Anulá los pagos vigentes de la obligación antes de anularla." });
                record = obligation;
                break;
            case "payments":
                var payment = await db.Set<Payment>().AsNoTracking().SingleOrDefaultAsync(row => row.PaymentId == id, ct);
                if (payment is null) return Results.NotFound();
                await RentalObligationEndpoints.LockObligation(db, payment.ObligationId).SingleAsync(ct);
                record = await db.Set<Payment>().FindAsync([id], ct);
                break;
            case "adjustments":
                var adjustment = await db.Set<ContractRentAdjustment>().AsNoTracking().SingleOrDefaultAsync(row => row.AdjustmentId == id, ct);
                if (adjustment is null) return Results.NotFound();
                await RentalContractEndpoints.LockContract(db, adjustment.RentalContractId).SingleAsync(ct);
                if (await ContractRentAdjustmentEndpoints.History(db, adjustment.RentalContractId)
                    .AnyAsync(row => row.EffectiveDate > adjustment.EffectiveDate && row.ArchivedAt == null, ct))
                    return Results.Conflict(new { detail = "Anulá primero los aumentos posteriores que siguen vigentes." });
                record = await db.Set<ContractRentAdjustment>().FindAsync([id], ct);
                break;
            default: return Results.NotFound();
        }

        if (record is null) return Results.NotFound();
        if (record.ArchivedAt.HasValue) return Results.NoContent();
        record.ArchivedAt = DateTimeOffset.UtcNow;
        record.ArchivedBy = CrmAccounts.AccountId(user);
        record.ArchiveReason = reason;
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateConcurrencyException) { return Results.Conflict(new { detail = "El registro cambió. Volvé a abrirlo." }); }
        await transaction.CommitAsync(ct);
        return Results.NoContent();
    }
}
