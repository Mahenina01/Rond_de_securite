package com.fortico.ronde_security.dtos.departement;

import java.util.List;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record LocationAssignmentRequest(
        @NotNull
        List<@NotNull @Positive Long> locationIds) {
}
