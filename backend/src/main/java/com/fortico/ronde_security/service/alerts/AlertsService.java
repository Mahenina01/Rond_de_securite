
package com.fortico.ronde_security.service.alerts;

import java.time.Instant;
import java.util.List;

import com.fortico.ronde_security.dtos.alerts.AlertsRequest;
import com.fortico.ronde_security.dtos.alerts.AlertsResponse;
import com.fortico.ronde_security.dtos.alerts.AlertDashboardSummary;
import com.fortico.ronde_security.dtos.alerts.AlertHistoryResponse;
import com.fortico.ronde_security.enums.AlertStatus;
import com.fortico.ronde_security.model.PointageRule;

public interface AlertsService {

  List<AlertsResponse> getAlerts(
      AlertStatus status,
      Long agentId,
      Long locationId,
      Instant from,
      Instant to);

  AlertsResponse getAlertById(Long id);

  AlertsResponse acknowledgeAlert(Long id);

  AlertsResponse acknowledgeAlert(Long id, String changedBy);

  AlertsResponse resolveAlert(Long id);

  AlertsResponse resolveAlert(Long id, String comment, String changedBy);

  AlertsResponse createAlert(AlertsRequest request);

  AlertsResponse createAutomaticAlert(
      PointageRule rule,
      Instant periodStart,
      Instant periodEnd,
      int expectedCount,
      long actualCount,
      String deduplicationKey);

  List<AlertHistoryResponse> getHistory(Long id);

  AlertDashboardSummary getDashboardSummary();

  void deleteAlert(Long id);

  void deleteAlert(Long id, String changedBy);
}