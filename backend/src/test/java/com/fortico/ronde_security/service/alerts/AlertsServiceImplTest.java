package com.fortico.ronde_security.service.alerts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.never;

import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.fortico.ronde_security.enums.AlertStatus;
import com.fortico.ronde_security.enums.PointageMode;
import com.fortico.ronde_security.model.Alerts;
import com.fortico.ronde_security.model.AlertHistory;
import com.fortico.ronde_security.model.Location;
import com.fortico.ronde_security.model.PointageRule;
import com.fortico.ronde_security.repo.AlertHistoryRepository;
import com.fortico.ronde_security.repo.AlertsRepository;
import com.fortico.ronde_security.repo.LocationRepository;
import com.fortico.ronde_security.service.notifications.NotificationService;

@ExtendWith(MockitoExtension.class)
class AlertsServiceImplTest {
    @Mock
    private AlertsRepository alertsRepository;

    @Mock
    private AlertsRealtimeService alertsRealtimeService;

    @Mock
    private LocationRepository locationRepository;

    @Mock
    private AlertHistoryRepository alertHistoryRepository;

    @Mock
    private NotificationService notificationService;

    @InjectMocks
    private AlertsServiceImpl alertsService;

    @Test
    void automaticAlertIsPersistedAndNotNotifiedAgainForSameWindow() {
        Location location = new Location();
        location.setId(12L);
        location.setName("Entrée");

        PointageRule rule = new PointageRule();
        rule.setId(7L);
        rule.setLocation(location);
        rule.setMode(PointageMode.GLOBAL);

        Instant start = Instant.parse("2026-01-01T00:00:00Z");
        Instant end = start.plusSeconds(3600);
        AtomicReference<Alerts> persistedAlert = new AtomicReference<>();
        when(alertsRepository.findByDeduplicationKey("window-key"))
                .thenAnswer(invocation -> Optional.ofNullable(persistedAlert.get()));
        when(alertsRepository.save(any(Alerts.class))).thenAnswer(invocation -> {
            Alerts alert = invocation.getArgument(0);
            alert.setId(44L);
            alert.setReceivedAt(start);
            persistedAlert.set(alert);
            return alert;
        });

        var firstResponse = alertsService.createAutomaticAlert(
                rule,
                start,
                end,
                3,
                1L,
                "window-key");
        var repeatedResponse = alertsService.createAutomaticAlert(
                rule,
                start,
                end,
                3,
                1L,
                "window-key");

        assertEquals(44L, firstResponse.id());
        assertEquals(AlertStatus.PENDING, firstResponse.status());
        assertEquals(3, firstResponse.expectedCount());
        assertEquals(1, firstResponse.actualCount());
        assertEquals(2, firstResponse.missingCount());
        assertEquals(firstResponse.id(), repeatedResponse.id());
        verify(alertsRepository, times(1)).save(any(Alerts.class));
        verify(alertHistoryRepository, times(1)).save(any());
        verify(alertsRealtimeService, times(1)).publishAlert(any());
        verify(notificationService, times(1)).createFromAutomatedAlert(
                any(),
                any(),
                any());
    }

    @Test
    void resolvingAlertStoresCommentAndPreservesItInsteadOfDeletingTheAlert() {
        Location location = new Location();
        location.setId(12L);
        location.setName("Entrée");
        Alerts alert = new Alerts();
        alert.setId(45L);
        alert.setLocationId(location);
        alert.setStatus(AlertStatus.ACKNOWLEDGED);
        alert.setReceivedAt(Instant.parse("2026-01-01T00:00:00Z"));
        when(alertsRepository.findById(45L)).thenReturn(Optional.of(alert));
        when(alertsRepository.save(alert)).thenReturn(alert);

        var response = alertsService.resolveAlert(45L, "Vérification terminée.", "admin");

        assertEquals(AlertStatus.RESOLVED, response.status());
        ArgumentCaptor<AlertHistory> historyCaptor = ArgumentCaptor.forClass(AlertHistory.class);
        verify(alertHistoryRepository).save(historyCaptor.capture());
        Assertions.assertEquals(AlertStatus.ACKNOWLEDGED, historyCaptor.getValue().getPreviousStatus());
        Assertions.assertEquals(AlertStatus.RESOLVED, historyCaptor.getValue().getNewStatus());
        Assertions.assertEquals("Vérification terminée.", historyCaptor.getValue().getComment());
        Assertions.assertEquals(45L, historyCaptor.getValue().getAlertId());
        verify(alertsRepository, never()).delete(alert);
    }
}
