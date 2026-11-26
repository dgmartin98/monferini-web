using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal sealed class Obligation : IArchivedRecord
{
    public DateTimeOffset? ArchivedAt { get; set; }
    public int? ArchivedBy { get; set; }
    public string? ArchiveReason { get; set; }
    public int ObligationId { get; set; }
    public int RentalContractId { get; set; }
    public string Concept { get; set; } = "";
    public string? Period { get; set; }
    public decimal Amount { get; set; }
    public Currency Currency { get; set; }
    public DateOnly DueDate { get; set; }
    public string? Notes { get; set; }
    public ICollection<Payment> Payments { get; } = new List<Payment>();
}

internal sealed class Payment : IArchivedRecord
{
    public DateTimeOffset? ArchivedAt { get; set; }
    public int? ArchivedBy { get; set; }
    public string? ArchiveReason { get; set; }
    public int PaymentId { get; set; }
    public int ObligationId { get; set; }
    public decimal Amount { get; set; }
    public DateOnly PaidAt { get; set; }
    public string? PaymentMethod { get; set; }
    public string? ReceiptReference { get; set; }
    public string? Notes { get; set; }
}

internal static class RentalObligationModel
{
    public static void Configure(ModelBuilder model)
    {
        var obligations = model.Entity<Obligation>();
        obligations.ToTable("Obligations", table => table.HasCheckConstraint("CK_Obligations_Amount", "[Amount] > 0"));
        obligations.Property(row => row.Concept).HasMaxLength(120);
        obligations.Property(row => row.Period).HasMaxLength(7);
        obligations.Property(row => row.Amount).HasPrecision(18, 2);
        obligations.Property(row => row.Currency).HasConversion<string>().HasMaxLength(3);
        obligations.HasOne<RentalContract>().WithMany().HasForeignKey(row => row.RentalContractId)
            .OnDelete(DeleteBehavior.Restrict);
        obligations.HasMany(row => row.Payments).WithOne().HasForeignKey(row => row.ObligationId)
            .OnDelete(DeleteBehavior.Restrict);

        var payments = model.Entity<Payment>();
        payments.ToTable("Payments", table => table.HasCheckConstraint("CK_Payments_Amount", "[Amount] > 0"));
        payments.Property(row => row.Amount).HasPrecision(18, 2);
    }
}
