package com.fortico.ronde_security.dtos.departement;

public record DepartementLocationResponse(
        Long id,
        String checkpointCode,
        String name,
        String deviceCode,
        Boolean isActive) {
}
