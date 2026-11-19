using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Monferini.Migrations;

[DbContext(typeof(ContactsDb))]
[Migration("20261116000100_InitialContacts")]
public sealed class InitialContacts : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "Contacts",
            columns: table => new
            {
                ContactId = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Name = table.Column<string>(type: "nvarchar(max)", nullable: false),
                Phone = table.Column<string>(type: "nvarchar(max)", nullable: true),
                Email = table.Column<string>(type: "nvarchar(max)", nullable: true),
                Notes = table.Column<string>(type: "nvarchar(max)", nullable: true),
                CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
            },
            constraints: table => table.PrimaryKey("PK_Contacts", row => row.ContactId));

        migrationBuilder.CreateTable(
            name: "ContactRoles",
            columns: table => new
            {
                ContactId = table.Column<int>(type: "int", nullable: false),
                RoleCode = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ContactRoles", row => new { row.ContactId, row.RoleCode });
                table.ForeignKey("FK_ContactRoles_Contacts_ContactId", row => row.ContactId,
                    "Contacts", "ContactId", onDelete: ReferentialAction.Cascade);
            });
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable("ContactRoles");
        migrationBuilder.DropTable("Contacts");
    }

    protected override void BuildTargetModel(ModelBuilder modelBuilder) =>
        BuildInitialContactsModel(modelBuilder);

    internal static void BuildInitialContactsModel(ModelBuilder modelBuilder)
    {
        modelBuilder.HasAnnotation("ProductVersion", "10.0.14")
            .HasAnnotation("Relational:MaxIdentifierLength", 128);
        modelBuilder.UseIdentityColumns();

        modelBuilder.Entity("Monferini.Contact", contact =>
        {
            contact.Property<int>("ContactId").ValueGeneratedOnAdd().HasColumnType("int").UseIdentityColumn();
            contact.Property<string>("Name").IsRequired().HasColumnType("nvarchar(max)");
            contact.Property<string>("Phone").HasColumnType("nvarchar(max)");
            contact.Property<string>("Email").HasColumnType("nvarchar(max)");
            contact.Property<string>("Notes").HasColumnType("nvarchar(max)");
            contact.Property<DateTimeOffset>("CreatedAt").HasColumnType("datetimeoffset");
            contact.Property<DateTimeOffset>("UpdatedAt").IsConcurrencyToken().HasColumnType("datetimeoffset");
            contact.HasKey("ContactId");
            contact.ToTable("Contacts");
        });

        modelBuilder.Entity("Monferini.ContactRole", role =>
        {
            role.Property<int>("ContactId").HasColumnType("int");
            role.Property<string>("RoleCode").IsRequired().HasMaxLength(16).HasColumnType("nvarchar(16)");
            role.HasKey("ContactId", "RoleCode");
            role.ToTable("ContactRoles");

            role.HasOne("Monferini.Contact", null).WithMany("Roles")
                .HasForeignKey("ContactId").OnDelete(DeleteBehavior.Cascade).IsRequired();
        });
    }
}
