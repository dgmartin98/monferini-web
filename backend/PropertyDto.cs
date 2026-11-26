namespace Monferini;

internal sealed record PropertyInput(PropertyType? PropertyType, string? Address, string? AddressComplement,
    string? Neighborhood, string? City, string? Province, int? Rooms, int? Bedrooms, int? Bathrooms,
    decimal? CoveredAreaM2, decimal? SemiCoveredAreaM2, decimal? UncoveredAreaM2, string? Notes, int[]? OwnerIds)
{
    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();
        if (PropertyType is null) errors["propertyType"] = ["Elegí el tipo de inmueble."];
        if (string.IsNullOrWhiteSpace(Address)) errors["address"] = ["Ingresá la dirección."];
        if (Rooms < 0 || Bedrooms < 0 || Bathrooms < 0)
            errors["counts"] = ["Las cantidades deben ser mayores o iguales a cero."];
        if (!PropertyValidation.ValidDecimal(CoveredAreaM2) || !PropertyValidation.ValidDecimal(SemiCoveredAreaM2)
            || !PropertyValidation.ValidDecimal(UncoveredAreaM2))
            errors["areas"] = ["Las superficies deben ser positivas o cero y admitir hasta dos decimales."];
        return errors;
    }

    public void Apply(Property property)
    {
        property.PropertyType = PropertyType!.Value;
        property.Address = Address!.Trim();
        property.AddressComplement = PropertyValidation.Clean(AddressComplement);
        property.Neighborhood = PropertyValidation.Clean(Neighborhood);
        property.City = PropertyValidation.Clean(City);
        property.Province = PropertyValidation.Clean(Province);
        property.Rooms = Rooms;
        property.Bedrooms = Bedrooms;
        property.Bathrooms = Bathrooms;
        property.CoveredAreaM2 = CoveredAreaM2;
        property.SemiCoveredAreaM2 = SemiCoveredAreaM2;
        property.UncoveredAreaM2 = UncoveredAreaM2;
        property.Notes = PropertyValidation.Clean(Notes);
    }
}

internal sealed record OperationInput(OperationType? OperationType, decimal? Price, Currency? Currency,
    decimal? ExpensesAmount, OperationStatus? Status, string? PublicationUrl, string? Notes)
{
    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();
        if (OperationType is null) errors["operationType"] = ["Elegí venta o alquiler."];
        if (Currency is null) errors["currency"] = ["Elegí la moneda."];
        if (Status is null) errors["status"] = ["Elegí el estado."];
        if (Price is null or <= 0 || !PropertyValidation.ValidDecimal(Price))
            errors["price"] = ["Ingresá un precio mayor a cero con hasta dos decimales."];
        if (!PropertyValidation.ValidDecimal(ExpensesAmount))
            errors["expensesAmount"] = ["Ingresá expensas válidas con hasta dos decimales."];
        if (PropertyValidation.Clean(PublicationUrl) is { } value &&
            (!Uri.TryCreate(value, UriKind.Absolute, out var url) || url.Scheme is not ("http" or "https")))
            errors["publicationUrl"] = ["Ingresá un enlace que empiece con http:// o https://."];
        return errors;
    }

    public void Apply(PropertyOperation operation)
    {
        operation.OperationType = OperationType!.Value;
        operation.Price = Price!.Value;
        operation.Currency = Currency!.Value;
        operation.ExpensesAmount = ExpensesAmount;
        operation.Status = Status!.Value;
        operation.PublicationUrl = PropertyValidation.Clean(PublicationUrl);
        operation.Notes = PropertyValidation.Clean(Notes);
        operation.UpdatedAt = DateTimeOffset.UtcNow;
    }
}

internal static class PropertyValidation
{
    public static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    public static bool ValidDecimal(decimal? value) =>
        value is null || (value >= 0 && value < 10_000_000_000_000_000m && decimal.Round(value.Value, 2) == value);
}

internal sealed record OwnerResponse(int ContactId, string Name);

internal sealed record PropertyResponse(int PropertyId, PropertyType PropertyType, string Address,
    string? AddressComplement, string? Neighborhood, string? City, string? Province, int? Rooms,
    int? Bedrooms, int? Bathrooms, decimal? CoveredAreaM2, decimal? SemiCoveredAreaM2,
    decimal? UncoveredAreaM2, string? Notes, OwnerResponse[] Owners, PropertyOperation[] Operations, DateTimeOffset? ArchivedAt, string? ArchiveReason)
{
    public static PropertyResponse From(Property row) =>
        new(row.PropertyId, row.PropertyType, row.Address, row.AddressComplement, row.Neighborhood,
            row.City, row.Province, row.Rooms, row.Bedrooms, row.Bathrooms, row.CoveredAreaM2,
            row.SemiCoveredAreaM2, row.UncoveredAreaM2, row.Notes,
            row.Owners.OrderBy(owner => owner.Contact.Name)
                .Select(owner => new OwnerResponse(owner.ContactId, owner.Contact.Name)).ToArray(),
            row.Operations.OrderBy(operation => operation.OperationId).ToArray(), row.ArchivedAt, row.ArchiveReason);
}
