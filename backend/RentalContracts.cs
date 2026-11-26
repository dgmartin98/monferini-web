using Microsoft.EntityFrameworkCore;

namespace Monferini;

public enum RentalContractStatus { Draft, Active, Ended, Cancelled }
public enum ContractPartyRole { Landlord, Tenant, Guarantor }

public sealed class RentalContract : IArchivedRecord
{
    public DateTimeOffset? ArchivedAt { get; set; }
    public int? ArchivedBy { get; set; }
    public string? ArchiveReason { get; set; }
    public int RentalContractId { get; set; }
    public int PropertyId { get; set; }
    public Property Property { get; set; } = null!;
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public decimal MonthlyRent { get; set; }
    public Currency Currency { get; set; }
    public RentalContractStatus Status { get; set; }
    public string? Notes { get; set; }
    public ICollection<ContractParty> Parties { get; } = new List<ContractParty>();
}

public sealed class ContractParty
{
    public int RentalContractId { get; set; }
    public int ContactId { get; set; }
    public Contact Contact { get; set; } = null!;
    public ContractPartyRole Role { get; set; }
}

internal static class RentalContractModel
{
    public static void Configure(ModelBuilder model)
    {
        var contracts = model.Entity<RentalContract>();
        contracts.ToTable("RentalContracts");
        contracts.HasOne(row => row.Property).WithMany().HasForeignKey(row => row.PropertyId)
            .OnDelete(DeleteBehavior.Restrict);
        contracts.Property(row => row.MonthlyRent).HasPrecision(18, 2);
        contracts.Property(row => row.Currency).HasConversion<string>().HasMaxLength(3);
        contracts.Property(row => row.Status).HasConversion<string>().HasMaxLength(16);
        contracts.HasMany(row => row.Parties).WithOne().HasForeignKey(row => row.RentalContractId);

        var parties = model.Entity<ContractParty>();
        parties.ToTable("ContractParties");
        parties.HasKey(row => new { row.RentalContractId, row.ContactId, row.Role });
        parties.Property(row => row.Role).HasConversion<string>().HasMaxLength(16);
        parties.HasOne(row => row.Contact).WithMany().HasForeignKey(row => row.ContactId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
