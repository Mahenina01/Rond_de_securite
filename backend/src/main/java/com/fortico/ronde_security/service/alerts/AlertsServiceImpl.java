package com.fortico.ronde_security.service.alerts;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.fortico.ronde_security.dtos.alerts.AlertDashboardSummary;
import com.fortico.ronde_security.dtos.alerts.AlertHistoryResponse;
import com.fortico.ronde_security.dtos.alerts.AlertsRequest;
import com.fortico.ronde_security.dtos.alerts.AlertsResponse;
import com.fortico.ronde_security.enums.AlertStatus;
import com.fortico.ronde_security.model.AlertHistory;
import com.fortico.ronde_security.model.Alerts;
import com.fortico.ronde_security.model.Location;
import com.fortico.ronde_security.model.PointageRule;
import com.fortico.ronde_security.repo.AlertHistoryRepository;
import com.fortico.ronde_security.repo.AlertsRepository;
import com.fortico.ronde_security.repo.LocationRepository;
import com.fortico.ronde_security.repo.specification.AlertsSpecification;
import com.fortico.ronde_security.service.notifications.NotificationService;

import jakarta.persistence.EntityNotFoundException;
import lombok.AllArgsConstructor;

@Service
@Transactional(readOnly = true)
@AllArgsConstructor
public class AlertsServiceImpl implements AlertsService {

  private final AlertsRepository alertsRepository;
  private final AlertsRealtimeService alertsRealtimeService;
  private final LocationRepository locationRepository;
  private final AlertHistoryRepository alertHistoryRepository;
  private final NotificationService notificationService;

  @Override
  @Transactional
  public AlertsResponse createAlert(AlertsRequest request) {
    Location location = locationRepository.findById(request.locationId())
        .orElseThrow(() -> new EntityNotFoundException(
            "Emplacement introuvable : " + request.locationId()));

    Alerts alert = new Alerts();
    alert.setMessage(request.message());
    alert.setLocationId(location);
    alert.setStatus(request.status());
    alert.setSource("MANUAL");
    setDepartmentSnapshot(alert, location);

    Alerts savedAlert = alertsRepository.save(alert);
    addHistory(savedAlert, null, savedAlert.getStatus(), "Alerte créée.", "SYSTEM");
    AlertsResponse response = toResponse(savedAlert);
    alertsRealtimeService.publishAlert(response);
    return response;
  }

  @Override
  public List<AlertsResponse> getAlerts(
      AlertStatus status,
      Long agentId,
      Long locationId,
      Instant from,
      Instant to) {
    if (from != null && to != null && from.isAfter(to)) {
      throw new IllegalArgumentException(
          "La date 'from' doit être antérieure ou égale à 'to'.");
    }

    Specification<Alerts> spec = Specification
        .where(AlertsSpecification.hasStatus(status))
        .and(AlertsSpecification.hasAgentId(agentId))
        .and(AlertsSpecification.hasLocationId(locationId))
        .and(AlertsSpecification.receivedAfter(from))
        .and(AlertsSpecification.receivedBefore(to));

    return alertsRepository
        .findAll(spec, Sort.by(Sort.Direction.DESC, "receivedAt"))
        .stream()
        .map(this::toResponse)
        .toList();
  }

  @Override
  public AlertsResponse getAlertById(Long id) {
    return toResponse(findAlert(id));
  }

  @Override
  @Transactional
  public AlertsResponse acknowledgeAlert(Long id) {
    return acknowledgeAlert(id, null);
  }

  @Override
  @Transactional
  public AlertsResponse acknowledgeAlert(Long id, String changedBy) {
    Alerts alert = findAlert(id);
    if (alert.getStatus() == AlertStatus.ACKNOWLEDGED) {
      return toResponse(alert);
    }
    if (alert.getStatus() == AlertStatus.RESOLVED
        || alert.getStatus() == AlertStatus.CANCELLED) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          "Une alerte résolue ou annulée ne peut pas être prise en compte.");
    }

    AlertStatus previousStatus = alert.getStatus();
    alert.setStatus(AlertStatus.ACKNOWLEDGED);
    Alerts savedAlert = alertsRepository.save(alert);
    addHistory(savedAlert, previousStatus, savedAlert.getStatus(), null, changedBy);
    AlertsResponse response = toResponse(savedAlert);
    alertsRealtimeService.publishAlert(response);
    return response;
  }

  @Override
  @Transactional
  public AlertsResponse resolveAlert(Long id) {
    return resolveAlert(id, null, null);
  }

  @Override
  @Transactional
  public AlertsResponse resolveAlert(Long id, String comment, String changedBy) {
    Alerts alert = findAlert(id);
    if (alert.getStatus() == AlertStatus.RESOLVED) {
      return toResponse(alert);
    }
    if (alert.getStatus() == AlertStatus.CANCELLED) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          "Une alerte annulée ne peut pas être résolue.");
    }

    AlertStatus previousStatus = alert.getStatus();
    alert.setStatus(AlertStatus.RESOLVED);
    Alerts savedAlert = alertsRepository.save(alert);
    addHistory(savedAlert, previousStatus, savedAlert.getStatus(), comment, changedBy);
    AlertsResponse response = toResponse(savedAlert);
    alertsRealtimeService.publishAlert(response);
    return response;
  }

  @Override
  @Transactional
  public void deleteAlert(Long id) {
    deleteAlert(id, null);
  }

  @Override
  @Transactional
  public void deleteAlert(Long id, String changedBy) {
    Alerts alert = findAlert(id);
    if (alert.getStatus() == AlertStatus.CANCELLED) {
      return;
    }

    AlertStatus previousStatus = alert.getStatus();
    alert.setStatus(AlertStatus.CANCELLED);
    Alerts savedAlert = alertsRepository.save(alert);
    addHistory(savedAlert, previousStatus, savedAlert.getStatus(), "Alerte annulée.", changedBy);
    alertsRealtimeService.publishAlert(toResponse(savedAlert));
  }

  @Override
  @Transactional
  public AlertsResponse createAutomaticAlert(
      PointageRule rule,
      Instant periodStart,
      Instant periodEnd,
      int expectedCount,
      long actualCount,
      String deduplicationKey) {
    var existing = alertsRepository.findByDeduplicationKey(deduplicationKey);
    if (existing.isPresent()) {
      return toResponse(existing.get());
    }

    Location location = rule.getLocation();
    int actual = (int) Math.min(actualCount, Integer.MAX_VALUE);
    int missing = Math.max(0, expectedCount - actual);
    String message = String.format(
        "Pointage manquant à %s : %d/%d pointage(s) entre %s et %s (%s).",
        location.getName(),
        actual,
        expectedCount,
        periodStart,
        periodEnd,
        rule.getMode());

    Alerts alert = new Alerts();
    alert.setMessage(message);
    alert.setLocationId(location);
    alert.setStatus(AlertStatus.PENDING);
    setDepartmentSnapshot(alert, location);
    alert.setPointageRule(rule);
    alert.setExpectedCount(expectedCount);
    alert.setActualCount(actual);
    alert.setMissingCount(missing);
    alert.setPeriodStart(periodStart);
    alert.setPeriodEnd(periodEnd);
    alert.setSource("CHECKIN_MONITOR");
    alert.setDeduplicationKey(deduplicationKey);

    Alerts savedAlert = alertsRepository.save(alert);
    addHistory(
        savedAlert,
        null,
        AlertStatus.PENDING,
        "Alerte générée automatiquement par la surveillance des pointages.",
        "SYSTEM");
    AlertsResponse response = toResponse(savedAlert);
    alertsRealtimeService.publishAlert(response);
    notificationService.createFromAutomatedAlert(
        "Pointage manquant",
        message,
        "CHECKIN_MISSING");
    return response;
  }

  @Override
  public List<AlertHistoryResponse> getHistory(Long id) {
    return alertHistoryRepository.findByAlertIdOrderByChangedAtAsc(id)
        .stream()
        .map(history -> new AlertHistoryResponse(
            history.getId(),
            history.getAlertId(),
            history.getPreviousStatus(),
            history.getNewStatus(),
            history.getComment(),
            history.getChangedBy(),
            history.getChangedAt()))
        .toList();
  }

  @Override
  public AlertDashboardSummary getDashboardSummary() {
    List<AlertStatus> pendingStatuses = List.of(AlertStatus.PENDING, AlertStatus.OPEN);
    List<Alerts> pendingAlerts = alertsRepository.findByStatusInOrderByReceivedAtDesc(pendingStatuses);
    Map<Long, List<Alerts>> byLocation = new LinkedHashMap<>();
    for (Alerts alert : pendingAlerts) {
      byLocation.computeIfAbsent(alert.getLocationId().getId(), ignored -> new ArrayList<>())
          .add(alert);
    }

    List<AlertDashboardSummary.LocationAnomaly> anomalies = byLocation.values().stream()
        .map(locationAlerts -> {
          Location location = locationAlerts.get(0).getLocationId();
          return new AlertDashboardSummary.LocationAnomaly(
              location.getId(),
              location.getName(),
              locationAlerts.get(0).getDepartmentName() != null
                  ? locationAlerts.get(0).getDepartmentName()
                  : location.getDepartement() == null ? null : location.getDepartement().getNom(),
              locationAlerts.size());
        })
        .toList();

    long pendingCount = alertsRepository.countByStatus(AlertStatus.PENDING)
        + alertsRepository.countByStatus(AlertStatus.OPEN);
    return new AlertDashboardSummary(
        alertsRepository.count(),
        pendingCount,
        alertsRepository.countByStatus(AlertStatus.ACKNOWLEDGED),
        alertsRepository.countByStatus(AlertStatus.RESOLVED),
        anomalies.size(),
        anomalies,
        alertsRepository.findTop10ByOrderByReceivedAtDesc()
            .stream()
            .map(this::toResponse)
            .toList());
  }

  private Alerts findAlert(Long id) {
    return alertsRepository.findById(id)
        .orElseThrow(() -> new EntityNotFoundException(
            "Alerte introuvable avec l'identifiant : " + id));
  }

  private void addHistory(
      Alerts alert,
      AlertStatus previousStatus,
      AlertStatus newStatus,
      String comment,
      String changedBy) {
    AlertHistory history = new AlertHistory();
    history.setAlertId(alert.getId());
    history.setPreviousStatus(previousStatus);
    history.setNewStatus(newStatus);
    history.setComment(comment);
    history.setChangedBy(changedBy == null || changedBy.isBlank() ? "SYSTEM" : changedBy);
    alertHistoryRepository.save(history);
  }

  private void setDepartmentSnapshot(Alerts alert, Location location) {
    if (location.getDepartement() != null) {
      alert.setDepartmentId(location.getDepartement().getId());
      alert.setDepartmentName(location.getDepartement().getNom());
    }
  }

  private AlertsResponse toResponse(Alerts alert) {
    Location location = alert.getLocationId();
    var device = location.getDevice();
    var agent = device == null ? null : device.getAgent();
    var department = location.getDepartement();
    return new AlertsResponse(
        alert.getId(),
        alert.getMessage(),
        location.getId(),
        alert.getStatus(),
        alert.getReceivedAt(),
        alert.getReceivedAt(),
        new AlertsResponse.LocationDetails(location.getName()),
        agent == null
            ? null
            : new AlertsResponse.AgentDetails(
                agent.getId(),
                agent.getAgentCode(),
                agent.getName(),
                agent.getPhone()),
        alert.getDepartmentId() != null
            ? alert.getDepartmentId()
            : department == null ? null : department.getId(),
        alert.getDepartmentName() != null
            ? alert.getDepartmentName()
            : department == null ? null : department.getNom(),
        alert.getPointageRule() == null ? null : alert.getPointageRule().getId(),
        alert.getExpectedCount(),
        alert.getActualCount(),
        alert.getMissingCount(),
        alert.getPeriodStart(),
        alert.getPeriodEnd(),
        alert.getSource());
  }
}
