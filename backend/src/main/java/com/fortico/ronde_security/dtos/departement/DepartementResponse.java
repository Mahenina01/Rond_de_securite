package com.fortico.ronde_security.dtos.departement;

import java.time.LocalDateTime;

public record DepartementResponse(
        Long id,
        String nom,
        String description,
        String lieu,
        Boolean isActive,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        long locationCount) {
}
