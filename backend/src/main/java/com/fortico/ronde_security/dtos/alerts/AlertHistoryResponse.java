package com.fortico.ronde_security.dtos.alerts;

import java.time.Instant;

import com.fortico.ronde_security.enums.AlertStatus;

public record AlertHistoryResponse(
        Long id,
        Long alertId,
        AlertStatus previousStatus,
        AlertStatus newStatus,
        String comment,
        String changedBy,
        Instant changedAt) {
}
