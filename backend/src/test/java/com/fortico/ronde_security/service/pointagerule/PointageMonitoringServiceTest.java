package com.fortico.ronde_security.service.pointagerule;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.fortico.ronde_security.enums.PointageMode;
import com.fortico.ronde_security.model.Location;
import com.fortico.ronde_security.model.PointageRule;
import com.fortico.ronde_security.repo.LogsRepository;
import com.fortico.ronde_security.repo.PointageRuleRepository;
import com.fortico.ronde_security.service.alerts.AlertsService;

@ExtendWith(MockitoExtension.class)
class PointageMonitoringServiceTest {
    private static final Instant ANCHOR = Instant.parse("2026-01-01T00:00:00Z");

    @Mock
    private PointageRuleRepository ruleRepository;

    @Mock
    private LogsRepository logsRepository;

    @Mock
    private AlertsService alertsService;

    @InjectMocks
    private PointageMonitoringService monitoringService;

    private PointageRule rule;

    @BeforeEach
    void setUp() {
        Location location = new Location();
        location.setId(12L);

        rule = new PointageRule();
        rule.setId(7L);
        rule.setLocation(location);
        rule.setRequiredCount(3);
        rule.setPeriodMinutes(60);
        rule.setMode(PointageMode.GLOBAL);
        rule.setToleranceMinutes(0);
        rule.setMonitoringStartedAt(ANCHOR);
        rule.setLastEvaluatedAt(ANCHOR);

        when(ruleRepository.findActiveForUpdate()).thenReturn(List.of(rule));
    }

    @Test
    void globalRuleCreatesOneAlertAfterInsufficientPointagesAndAdvancesItsWindow() {
        Instant windowEnd = ANCHOR.plusSeconds(3600);

        monitoringService.evaluateDueRules(windowEnd);
        monitoringService.evaluateDueRules(windowEnd.plusSeconds(60));

        verify(alertsService).createAutomaticAlert(
                eq(rule),
                eq(ANCHOR),
                eq(windowEnd),
                eq(3),
                eq(0L),
                eq("pointage:7:1767225600000:1767229200000"));
        verify(alertsService, times(1)).createAutomaticAlert(
                any(),
                any(),
                any(),
                anyInt(),
                anyLong(),
                any());
    }

    @Test
    void globalRuleWaitsForConfiguredTolerance() {
        rule.setToleranceMinutes(5);

        monitoringService.evaluateDueRules(ANCHOR.plusSeconds(3600));
        verify(alertsService, never()).createAutomaticAlert(
                any(),
                any(),
                any(),
                any(Integer.class),
                any(Long.class),
                any());

        monitoringService.evaluateDueRules(ANCHOR.plusSeconds(3900));
        verify(alertsService).createAutomaticAlert(
                eq(rule),
                eq(ANCHOR),
                eq(ANCHOR.plusSeconds(3600)),
                eq(3),
                eq(0L),
                any());
    }

    @Test
    void distributedRuleChecksEachEvenlySpacedSlotIndependently() {
        rule.setMode(PointageMode.DISTRIBUTED);

        Instant firstSlotEnd = ANCHOR.plusSeconds(1200);
        monitoringService.evaluateDueRules(firstSlotEnd);

        verify(alertsService).createAutomaticAlert(
                eq(rule),
                eq(ANCHOR),
                eq(firstSlotEnd),
                eq(1),
                eq(0L),
                eq("pointage:7:1767225600000:1767226800000"));
        verify(alertsService, times(1)).createAutomaticAlert(
                any(),
                any(),
                any(),
                anyInt(),
                anyLong(),
                any());
    }
}
