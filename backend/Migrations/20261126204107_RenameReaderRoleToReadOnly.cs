using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Monferini.Api.Migrations
{
    /// <inheritdoc />
    public partial class RenameReaderRoleToReadOnly : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("UPDATE [CrmAccounts] SET [Role] = N'ReadOnly' WHERE [Role] = N'Reader';");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("UPDATE [CrmAccounts] SET [Role] = N'Reader' WHERE [Role] = N'ReadOnly';");
        }
    }
}
