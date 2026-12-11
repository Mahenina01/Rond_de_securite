package com.fortico.ronde_security.dtos.departement;

import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record DepartementRequest(
        @NotBlank @Size(max = 100) String nom,
        @Size(max = 2000) String description,
        @NotBlank @Size(max = 150) String lieu,
        Boolean isActive,
        List<@NotNull @Positive Long> locationIds) {
}
