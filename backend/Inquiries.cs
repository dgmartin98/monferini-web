using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal enum InquiryChannel { Phone, WhatsApp, Email, Web, Portal, Other }
internal enum InquiryStatus { Open, Answered, Closed }
internal enum FollowUpType { Call, WhatsApp, Email, Visit, Other }
internal enum FollowUpStatus { Pending, Completed, Cancelled }

internal sealed class Inquiry
{
    public int InquiryId { get; set; }
    public int ContactId { get; set; }
    public Contact Contact { get; set; } = null!;
    public int? OperationId { get; set; }
    public PropertyOperation? Operation { get; set; }
    public DateTimeOffset ReceivedAt { get; set; }
    public InquiryChannel Channel { get; set; }
    public string? Message { get; set; }
    public InquiryStatus Status { get; set; }
    public string? Notes { get; set; }
    public string? ImportSourceData { get; set; }
    public ICollection<FollowUp> FollowUps { get; } = new List<FollowUp>();
}

internal sealed class FollowUp
{
    public int FollowUpId { get; set; }
    public int ContactId { get; set; }
    public Contact Contact { get; set; } = null!;
    public int? InquiryId { get; set; }
    public Inquiry? Inquiry { get; set; }
    public FollowUpType Type { get; set; }
    public string Description { get; set; } = "";
    public DateTimeOffset? DueAt { get; set; }
    public FollowUpStatus Status { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
    public string? Notes { get; set; }
}

internal static class InquiryModel
{
    public static void Configure(ModelBuilder model)
    {
        var inquiries = model.Entity<Inquiry>();
        inquiries.ToTable("Inquiries");
        inquiries.HasKey(row => row.InquiryId);
        inquiries.Property(row => row.Channel).HasConversion<string>().HasMaxLength(16);
        inquiries.Property(row => row.Status).HasConversion<string>().HasMaxLength(16);
        inquiries.Property(row => row.Message).HasMaxLength(4000);
        inquiries.Property(row => row.Notes).HasMaxLength(2000);
        inquiries.Property(row => row.ImportSourceData).HasColumnType("nvarchar(max)");
        inquiries.HasOne(row => row.Contact).WithMany().HasForeignKey(row => row.ContactId)
            .OnDelete(DeleteBehavior.Restrict);
        inquiries.HasOne(row => row.Operation).WithMany().HasForeignKey(row => row.OperationId)
            .OnDelete(DeleteBehavior.Restrict);
        inquiries.HasMany(row => row.FollowUps).WithOne(row => row.Inquiry).HasForeignKey(row => row.InquiryId)
            .OnDelete(DeleteBehavior.Restrict);
        inquiries.HasIndex(row => row.ReceivedAt);

        var followUps = model.Entity<FollowUp>();
        followUps.ToTable("FollowUps");
        followUps.HasKey(row => row.FollowUpId);
        followUps.Property(row => row.Type).HasConversion<string>().HasMaxLength(16);
        followUps.Property(row => row.Status).HasConversion<string>().HasMaxLength(16);
        followUps.Property(row => row.Description).HasMaxLength(500);
        followUps.Property(row => row.Notes).HasMaxLength(2000);
        followUps.HasOne(row => row.Contact).WithMany().HasForeignKey(row => row.ContactId)
            .OnDelete(DeleteBehavior.Restrict);
        followUps.HasIndex(row => row.DueAt);
    }
}
