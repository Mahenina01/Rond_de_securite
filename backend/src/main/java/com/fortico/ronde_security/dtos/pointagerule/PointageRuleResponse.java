package com.fortico.ronde_security.dtos.pointagerule;

import java.time.Instant;

import com.fortico.ronde_security.enums.PointageMode;

public record PointageRuleResponse(
        Long id,
        Long locationId,
        String locationName,
        String checkpointCode,
        Integer requiredCount,
        Integer periodMinutes,
        PointageMode mode,
        Integer toleranceMinutes,
        Boolean active,
        Instant createdAt,
        Instant updatedAt) {
}
