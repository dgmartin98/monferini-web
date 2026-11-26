using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Monferini.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddAccountsAndRecordArchives : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_ContractRentAdjustments_RentalContractId_EffectiveDate",
                table: "ContractRentAdjustments");

            migrationBuilder.AddColumn<string>(
                name: "ArchiveReason",
                table: "RentalContracts",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ArchivedAt",
                table: "RentalContracts",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ArchivedBy",
                table: "RentalContracts",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ArchiveReason",
                table: "PropertyOperations",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ArchivedAt",
                table: "PropertyOperations",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ArchivedBy",
                table: "PropertyOperations",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ArchiveReason",
                table: "Properties",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ArchivedAt",
                table: "Properties",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ArchivedBy",
                table: "Properties",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ArchiveReason",
                table: "Payments",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ArchivedAt",
                table: "Payments",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ArchivedBy",
                table: "Payments",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ArchiveReason",
                table: "Obligations",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ArchivedAt",
                table: "Obligations",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ArchivedBy",
                table: "Obligations",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ArchiveReason",
                table: "FinancialMovements",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ArchivedAt",
                table: "FinancialMovements",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ArchivedBy",
                table: "FinancialMovements",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ArchiveReason",
                table: "ContractRentAdjustments",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ArchivedAt",
                table: "ContractRentAdjustments",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ArchivedBy",
                table: "ContractRentAdjustments",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ArchiveReason",
                table: "Contacts",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ArchivedAt",
                table: "Contacts",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ArchivedBy",
                table: "Contacts",
                type: "int",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CrmAccounts",
                columns: table => new
                {
                    CrmAccountId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Username = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Role = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Active = table.Column<bool>(type: "bit", nullable: false),
                    SessionVersion = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CrmAccounts", x => x.CrmAccountId);
                });

            migrationBuilder.CreateIndex(
                name: "IX_RentalContracts_ArchivedBy",
                table: "RentalContracts",
                column: "ArchivedBy");

            migrationBuilder.CreateIndex(
                name: "IX_PropertyOperations_ArchivedBy",
                table: "PropertyOperations",
                column: "ArchivedBy");

            migrationBuilder.CreateIndex(
                name: "IX_Properties_ArchivedBy",
                table: "Properties",
                column: "ArchivedBy");

            migrationBuilder.CreateIndex(
                name: "IX_Payments_ArchivedBy",
                table: "Payments",
                column: "ArchivedBy");

            migrationBuilder.CreateIndex(
                name: "IX_Obligations_ArchivedBy",
                table: "Obligations",
                column: "ArchivedBy");

            migrationBuilder.CreateIndex(
                name: "IX_FinancialMovements_ArchivedBy",
                table: "FinancialMovements",
                column: "ArchivedBy");

            migrationBuilder.CreateIndex(
                name: "IX_ContractRentAdjustments_ArchivedBy",
                table: "ContractRentAdjustments",
                column: "ArchivedBy");

            migrationBuilder.CreateIndex(
                name: "IX_ContractRentAdjustments_RentalContractId_EffectiveDate",
                table: "ContractRentAdjustments",
                columns: new[] { "RentalContractId", "EffectiveDate" },
                unique: true,
                filter: "[ArchivedAt] IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Contacts_ArchivedBy",
                table: "Contacts",
                column: "ArchivedBy");

            migrationBuilder.CreateIndex(
                name: "IX_CrmAccounts_Username",
                table: "CrmAccounts",
                column: "Username",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Contacts_CrmAccounts_ArchivedBy",
                table: "Contacts",
                column: "ArchivedBy",
                principalTable: "CrmAccounts",
                principalColumn: "CrmAccountId",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_ContractRentAdjustments_CrmAccounts_ArchivedBy",
                table: "ContractRentAdjustments",
                column: "ArchivedBy",
                principalTable: "CrmAccounts",
                principalColumn: "CrmAccountId",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_FinancialMovements_CrmAccounts_ArchivedBy",
                table: "FinancialMovements",
                column: "ArchivedBy",
                principalTable: "CrmAccounts",
                principalColumn: "CrmAccountId",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Obligations_CrmAccounts_ArchivedBy",
                table: "Obligations",
                column: "ArchivedBy",
                principalTable: "CrmAccounts",
                principalColumn: "CrmAccountId",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Payments_CrmAccounts_ArchivedBy",
                table: "Payments",
                column: "ArchivedBy",
                principalTable: "CrmAccounts",
                principalColumn: "CrmAccountId",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Properties_CrmAccounts_ArchivedBy",
                table: "Properties",
                column: "ArchivedBy",
                principalTable: "CrmAccounts",
                principalColumn: "CrmAccountId",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PropertyOperations_CrmAccounts_ArchivedBy",
                table: "PropertyOperations",
                column: "ArchivedBy",
                principalTable: "CrmAccounts",
                principalColumn: "CrmAccountId",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_RentalContracts_CrmAccounts_ArchivedBy",
                table: "RentalContracts",
                column: "ArchivedBy",
                principalTable: "CrmAccounts",
                principalColumn: "CrmAccountId",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Contacts_CrmAccounts_ArchivedBy",
                table: "Contacts");

            migrationBuilder.DropForeignKey(
                name: "FK_ContractRentAdjustments_CrmAccounts_ArchivedBy",
                table: "ContractRentAdjustments");

            migrationBuilder.DropForeignKey(
                name: "FK_FinancialMovements_CrmAccounts_ArchivedBy",
                table: "FinancialMovements");

            migrationBuilder.DropForeignKey(
                name: "FK_Obligations_CrmAccounts_ArchivedBy",
                table: "Obligations");

            migrationBuilder.DropForeignKey(
                name: "FK_Payments_CrmAccounts_ArchivedBy",
                table: "Payments");

            migrationBuilder.DropForeignKey(
                name: "FK_Properties_CrmAccounts_ArchivedBy",
                table: "Properties");

            migrationBuilder.DropForeignKey(
                name: "FK_PropertyOperations_CrmAccounts_ArchivedBy",
                table: "PropertyOperations");

            migrationBuilder.DropForeignKey(
                name: "FK_RentalContracts_CrmAccounts_ArchivedBy",
                table: "RentalContracts");

            migrationBuilder.DropTable(
                name: "CrmAccounts");

            migrationBuilder.DropIndex(
                name: "IX_RentalContracts_ArchivedBy",
                table: "RentalContracts");

            migrationBuilder.DropIndex(
                name: "IX_PropertyOperations_ArchivedBy",
                table: "PropertyOperations");

            migrationBuilder.DropIndex(
                name: "IX_Properties_ArchivedBy",
                table: "Properties");

            migrationBuilder.DropIndex(
                name: "IX_Payments_ArchivedBy",
                table: "Payments");

            migrationBuilder.DropIndex(
                name: "IX_Obligations_ArchivedBy",
                table: "Obligations");

            migrationBuilder.DropIndex(
                name: "IX_FinancialMovements_ArchivedBy",
                table: "FinancialMovements");

            migrationBuilder.DropIndex(
                name: "IX_ContractRentAdjustments_ArchivedBy",
                table: "ContractRentAdjustments");

            migrationBuilder.DropIndex(
                name: "IX_ContractRentAdjustments_RentalContractId_EffectiveDate",
                table: "ContractRentAdjustments");

            migrationBuilder.DropIndex(
                name: "IX_Contacts_ArchivedBy",
                table: "Contacts");

            migrationBuilder.DropColumn(
                name: "ArchiveReason",
                table: "RentalContracts");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "RentalContracts");

            migrationBuilder.DropColumn(
                name: "ArchivedBy",
                table: "RentalContracts");

            migrationBuilder.DropColumn(
                name: "ArchiveReason",
                table: "PropertyOperations");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "PropertyOperations");

            migrationBuilder.DropColumn(
                name: "ArchivedBy",
                table: "PropertyOperations");

            migrationBuilder.DropColumn(
                name: "ArchiveReason",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "ArchivedBy",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "ArchiveReason",
                table: "Payments");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "Payments");

            migrationBuilder.DropColumn(
                name: "ArchivedBy",
                table: "Payments");

            migrationBuilder.DropColumn(
                name: "ArchiveReason",
                table: "Obligations");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "Obligations");

            migrationBuilder.DropColumn(
                name: "ArchivedBy",
                table: "Obligations");

            migrationBuilder.DropColumn(
                name: "ArchiveReason",
                table: "FinancialMovements");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "FinancialMovements");

            migrationBuilder.DropColumn(
                name: "ArchivedBy",
                table: "FinancialMovements");

            migrationBuilder.DropColumn(
                name: "ArchiveReason",
                table: "ContractRentAdjustments");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "ContractRentAdjustments");

            migrationBuilder.DropColumn(
                name: "ArchivedBy",
                table: "ContractRentAdjustments");

            migrationBuilder.DropColumn(
                name: "ArchiveReason",
                table: "Contacts");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "Contacts");

            migrationBuilder.DropColumn(
                name: "ArchivedBy",
                table: "Contacts");

            migrationBuilder.CreateIndex(
                name: "IX_ContractRentAdjustments_RentalContractId_EffectiveDate",
                table: "ContractRentAdjustments",
                columns: new[] { "RentalContractId", "EffectiveDate" },
                unique: true);
        }
    }
}
