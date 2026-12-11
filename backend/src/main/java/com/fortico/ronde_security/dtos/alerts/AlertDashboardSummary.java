package com.fortico.ronde_security.dtos.alerts;

import java.util.List;

public record AlertDashboardSummary(
        long total,
        long pending,
        long acknowledged,
        long resolved,
        int locationsWithAnomalies,
        List<LocationAnomaly> locations,
        List<AlertsResponse> recentAlerts) {

    public record LocationAnomaly(
            Long locationId,
            String locationName,
            String departmentName,
            long pendingAlerts) {
    }
}
