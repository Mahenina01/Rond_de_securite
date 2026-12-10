package com.fortico.ronde_security.dtos.departement;

import java.time.LocalDateTime;
import java.util.List;

public record DepartementDetailsResponse(
        Long id,
        String nom,
        String description,
        String lieu,
        Boolean isActive,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        long locationCount,
        List<DepartementLocationResponse> locations) {
}
