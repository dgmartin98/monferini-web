using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal enum MovementType { Income, Expense }

internal sealed class FinancialMovement : IArchivedRecord
{
    public DateTimeOffset? ArchivedAt { get; set; }
    public int? ArchivedBy { get; set; }
    public string? ArchiveReason { get; set; }
    public int FinancialMovementId { get; set; }
    public MovementType MovementType { get; set; }
    public DateOnly MovementDate { get; set; }
    public string Concept { get; set; } = "";
    public string? Category { get; set; }
    public decimal Amount { get; set; }
    public Currency Currency { get; set; }
    public int? ContactId { get; set; }
    public Contact? Contact { get; set; }
    public RoleCode? ContactRoleCode { get; set; }
    public string? PaymentMethod { get; set; }
    public string? ReceiptReference { get; set; }
    public string? Notes { get; set; }
}

internal static class FinancialMovementModel
{
    internal const string ContactRoleConstraint = "FK_FinancialMovements_ContactRoles";
    internal const string ContactConstraint = "FK_FinancialMovements_Contacts";

    public static void Configure(ModelBuilder model)
    {
        var movements = model.Entity<FinancialMovement>();
        movements.ToTable("FinancialMovements", table =>
        {
            table.HasCheckConstraint("CK_FinancialMovements_Amount", "[Amount] > 0");
            table.HasCheckConstraint("CK_FinancialMovements_ContactRole", "[ContactRoleCode] IS NULL OR [ContactId] IS NOT NULL");
        });
        movements.HasOne(row => row.Contact).WithMany().HasForeignKey(row => row.ContactId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName(ContactConstraint);
        movements.HasOne<ContactRole>().WithMany().HasForeignKey(row => new { row.ContactId, row.ContactRoleCode })
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName(ContactRoleConstraint);
        movements.HasIndex(row => row.MovementDate);
        movements.Property(row => row.MovementType).HasConversion<string>().HasMaxLength(8);
        movements.Property(row => row.Currency).HasConversion<string>().HasMaxLength(3);
        movements.Property(row => row.ContactRoleCode).HasConversion<string>().HasMaxLength(16);
        movements.Property(row => row.Amount).HasPrecision(18, 2);
        movements.Property(row => row.Concept).HasMaxLength(120);
    }
}
