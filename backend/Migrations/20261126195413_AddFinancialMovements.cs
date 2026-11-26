using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Monferini.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddFinancialMovements : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "FinancialMovements",
                columns: table => new
                {
                    FinancialMovementId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    MovementType = table.Column<string>(type: "nvarchar(8)", maxLength: 8, nullable: false),
                    MovementDate = table.Column<DateOnly>(type: "date", nullable: false),
                    Concept = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Category = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Amount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Currency = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                    ContactId = table.Column<int>(type: "int", nullable: true),
                    ContactRoleCode = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: true),
                    PaymentMethod = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    ReceiptReference = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FinancialMovements", x => x.FinancialMovementId);
                    table.CheckConstraint("CK_FinancialMovements_Amount", "[Amount] > 0");
                    table.CheckConstraint("CK_FinancialMovements_ContactRole", "[ContactRoleCode] IS NULL OR [ContactId] IS NOT NULL");
                    table.ForeignKey(
                        name: "FK_FinancialMovements_ContactRoles",
                        columns: x => new { x.ContactId, x.ContactRoleCode },
                        principalTable: "ContactRoles",
                        principalColumns: new[] { "ContactId", "RoleCode" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FinancialMovements_Contacts",
                        column: x => x.ContactId,
                        principalTable: "Contacts",
                        principalColumn: "ContactId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_FinancialMovements_ContactId_ContactRoleCode",
                table: "FinancialMovements",
                columns: new[] { "ContactId", "ContactRoleCode" });

            migrationBuilder.CreateIndex(
                name: "IX_FinancialMovements_MovementDate",
                table: "FinancialMovements",
                column: "MovementDate");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "FinancialMovements");
        }
    }
}
