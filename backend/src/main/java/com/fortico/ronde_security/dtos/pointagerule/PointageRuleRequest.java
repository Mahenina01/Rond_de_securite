package com.fortico.ronde_security.dtos.pointagerule;

import com.fortico.ronde_security.enums.PointageMode;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;

public record PointageRuleRequest(
        @NotNull @Positive Long locationId,
        @NotNull @Positive @Max(1000) Integer requiredCount,
        @NotNull @Positive @Max(525600) Integer periodMinutes,
        @NotNull PointageMode mode,
        @NotNull @PositiveOrZero @Max(525600) Integer toleranceMinutes,
        Boolean active) {
}
