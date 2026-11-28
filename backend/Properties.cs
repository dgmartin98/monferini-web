using Microsoft.EntityFrameworkCore;

namespace Monferini;

public enum PropertyType { Apartment, PH, House, Land, Commercial, Garage, Other }
public enum RelationshipType { Owner }
public enum OperationType { Sale, Rent }
public enum Currency { ARS, USD }
public enum OperationStatus { Draft, Active, Reserved, Paused, Closed }

public sealed class Property : IArchivedRecord
{
    public DateTimeOffset? ArchivedAt { get; set; }
    public int? ArchivedBy { get; set; }
    public string? ArchiveReason { get; set; }
    public int PropertyId { get; set; }
    public PropertyType PropertyType { get; set; }
    public string Address { get; set; } = "";
    public string? AddressComplement { get; set; }
    public string? Neighborhood { get; set; }
    public string? City { get; set; }
    public string? Province { get; set; }
    public int? Rooms { get; set; }
    public int? Bedrooms { get; set; }
    public int? Bathrooms { get; set; }
    public decimal? CoveredAreaM2 { get; set; }
    public decimal? SemiCoveredAreaM2 { get; set; }
    public decimal? UncoveredAreaM2 { get; set; }
    public string? Notes { get; set; }
    public ICollection<PropertyContact> Owners { get; } = new List<PropertyContact>();
    public ICollection<PropertyOperation> Operations { get; } = new List<PropertyOperation>();
}

public sealed class PropertyContact
{
    public int PropertyId { get; set; }
    public int ContactId { get; set; }
    public RelationshipType RelationshipType { get; set; }
    public Contact Contact { get; set; } = null!;
}

public sealed class PropertyOperation : IArchivedRecord
{
    public DateTimeOffset? ArchivedAt { get; set; }
    public int? ArchivedBy { get; set; }
    public string? ArchiveReason { get; set; }
    public int OperationId { get; set; }
    public int PropertyId { get; set; }
    public Property Property { get; set; } = null!;
    public OperationType OperationType { get; set; }
    public decimal Price { get; set; }
    public Currency Currency { get; set; }
    public decimal? ExpensesAmount { get; set; }
    public OperationStatus Status { get; set; }
    public string? PublicationUrl { get; set; }
    public string? Notes { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

internal static class PropertyModel
{
    public static void Configure(ModelBuilder model)
    {
        var properties = model.Entity<Property>();
        properties.ToTable("Properties");
        properties.Property(row => row.PropertyType).HasConversion<string>().HasMaxLength(16);
        properties.Property(row => row.CoveredAreaM2).HasPrecision(18, 2);
        properties.Property(row => row.SemiCoveredAreaM2).HasPrecision(18, 2);
        properties.Property(row => row.UncoveredAreaM2).HasPrecision(18, 2);
        properties.HasMany(row => row.Owners).WithOne().HasForeignKey(row => row.PropertyId);
        properties.HasMany(row => row.Operations).WithOne(row => row.Property).HasForeignKey(row => row.PropertyId);

        var contacts = model.Entity<PropertyContact>();
        contacts.ToTable("PropertyContacts");
        contacts.HasKey(row => new { row.PropertyId, row.ContactId, row.RelationshipType });
        contacts.Property(row => row.RelationshipType).HasConversion<string>().HasMaxLength(16);
        contacts.HasOne(row => row.Contact).WithMany().HasForeignKey(row => row.ContactId)
            .OnDelete(DeleteBehavior.Restrict);

        var operations = model.Entity<PropertyOperation>();
        operations.ToTable("PropertyOperations", table => table.HasCheckConstraint("CK_PropertyOperations_Price", "[Price] > 0"));
        operations.HasKey(row => row.OperationId);
        operations.Property(row => row.OperationType).HasConversion<string>().HasMaxLength(8);
        operations.Property(row => row.Currency).HasConversion<string>().HasMaxLength(3);
        operations.Property(row => row.Status).HasConversion<string>().HasMaxLength(16);
        operations.Property(row => row.Price).HasPrecision(18, 2);
        operations.Property(row => row.ExpensesAmount).HasPrecision(18, 2);
    }
}
