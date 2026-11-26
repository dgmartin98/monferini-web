using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal sealed class ContractRentAdjustment : IArchivedRecord
{
    public DateTimeOffset? ArchivedAt { get; set; }
    public int? ArchivedBy { get; set; }
    public string? ArchiveReason { get; set; }
    public int AdjustmentId { get; set; }
    public int RentalContractId { get; set; }
    public DateOnly EffectiveDate { get; set; }
    public decimal PreviousMonthlyRent { get; set; }
    public decimal IncreasePercentage { get; set; }
    public decimal NewMonthlyRent { get; set; }
    public Currency Currency { get; set; }
    public string? Notes { get; set; }
}

internal static class ContractRentAdjustmentModel
{
    public static void Configure(ModelBuilder model)
    {
        var adjustments = model.Entity<ContractRentAdjustment>();
        adjustments.ToTable("ContractRentAdjustments", table =>
            table.HasCheckConstraint("CK_ContractRentAdjustments_PositiveValues",
                "[PreviousMonthlyRent] > 0 AND [IncreasePercentage] > 0 AND [NewMonthlyRent] > 0"));
        adjustments.HasKey(row => row.AdjustmentId);
        adjustments.HasOne<RentalContract>().WithMany().HasForeignKey(row => row.RentalContractId)
            .OnDelete(DeleteBehavior.Restrict);
        adjustments.HasIndex(row => new { row.RentalContractId, row.EffectiveDate }).IsUnique().HasFilter("[ArchivedAt] IS NULL");
        adjustments.Property(row => row.PreviousMonthlyRent).HasPrecision(18, 2);
        adjustments.Property(row => row.IncreasePercentage).HasPrecision(9, 4);
        adjustments.Property(row => row.NewMonthlyRent).HasPrecision(18, 2);
        adjustments.Property(row => row.Currency).HasConversion<string>().HasMaxLength(3);
    }
}
