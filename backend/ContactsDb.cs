using Microsoft.EntityFrameworkCore;

namespace Monferini;

public enum RoleCode { Owner, Buyer, Tenant, Seller, Other, Landlord, Guarantor }

public sealed class Contact : IArchivedRecord
{
    public DateTimeOffset? ArchivedAt { get; set; }
    public int? ArchivedBy { get; set; }
    public string? ArchiveReason { get; set; }
    public int ContactId { get; set; }
    public required string Name { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? Notes { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public ICollection<ContactRole> Roles { get; } = new List<ContactRole>();
}

public sealed class ContactRole
{
    public int ContactId { get; set; }
    public RoleCode RoleCode { get; set; }
}

public sealed class ContactsDb(DbContextOptions<ContactsDb> options) : DbContext(options)
{
    public DbSet<Contact> Contacts => Set<Contact>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        var contacts = model.Entity<Contact>();
        contacts.ToTable("Contacts");
        contacts.Property(contact => contact.UpdatedAt).IsConcurrencyToken();
        contacts.HasMany(contact => contact.Roles).WithOne().HasForeignKey(role => role.ContactId);

        var roles = model.Entity<ContactRole>();
        roles.ToTable("ContactRoles");
        roles.HasKey(role => new { role.ContactId, role.RoleCode });
        roles.Property(role => role.RoleCode).HasConversion<string>().HasMaxLength(16);
        PropertyModel.Configure(model);
        RentalContractModel.Configure(model);
        RentalObligationModel.Configure(model);
        ContractRentAdjustmentModel.Configure(model);
        FinancialMovementModel.Configure(model);
        InquiryModel.Configure(model);
        CrmAccounts.Configure(model);
        RecordArchives.Configure(model);
    }
}
