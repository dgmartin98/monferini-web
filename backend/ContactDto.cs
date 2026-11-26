namespace Monferini;

public sealed record ContactInput(string? Name, string? Phone, string? Email, string? Notes, string[]? Roles)
{
    private static readonly Dictionary<string, RoleCode> AllowedRoles =
        Enum.GetValues<RoleCode>().ToDictionary(role => role.ToString(), StringComparer.Ordinal);

    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(Name))
            errors["name"] = ["Ingresá un nombre o razón social."];

        if (Roles is not { Length: > 0 } || Roles.Any(role => role is null || !AllowedRoles.ContainsKey(role)))
            errors["roles"] = ["Elegí al menos un rol válido."];

        return errors;
    }

    public void Apply(Contact contact)
    {
        contact.Name = Name!.Trim();
        contact.Phone = Clean(Phone);
        contact.Email = Clean(Email);
        contact.Notes = Clean(Notes);
        var now = DateTimeOffset.UtcNow;
        contact.UpdatedAt = now > contact.UpdatedAt ? now : contact.UpdatedAt.AddTicks(1);

        var requested = Roles!.Select(role => AllowedRoles[role]).ToHashSet();
        foreach (var existing in contact.Roles.ToArray())
        {
            if (!requested.Contains(existing.RoleCode))
                contact.Roles.Remove(existing);
        }

        var existingCodes = contact.Roles.Select(role => role.RoleCode).ToHashSet();
        foreach (var role in requested.Except(existingCodes))
            contact.Roles.Add(new ContactRole { ContactId = contact.ContactId, RoleCode = role });
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public sealed record ContactResponse(int ContactId, string Name, string? Phone, string? Email,
    string? Notes, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, string[] Roles, DateTimeOffset? ArchivedAt, string? ArchiveReason)
{
    public static ContactResponse From(Contact contact) =>
        new(contact.ContactId, contact.Name, contact.Phone, contact.Email, contact.Notes,
            contact.CreatedAt, contact.UpdatedAt,
            contact.Roles.OrderBy(role => role.RoleCode).Select(role => role.RoleCode.ToString()).ToArray(), contact.ArchivedAt, contact.ArchiveReason);
}
