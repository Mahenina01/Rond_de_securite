package com.fortico.ronde_security.service.pointagerule;

import java.time.Duration;
import java.time.Instant;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fortico.ronde_security.enums.LogStatus;
import com.fortico.ronde_security.enums.PointageMode;
import com.fortico.ronde_security.model.PointageRule;
import com.fortico.ronde_security.repo.LogsRepository;
import com.fortico.ronde_security.repo.PointageRuleRepository;
import com.fortico.ronde_security.service.alerts.AlertsService;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class PointageMonitoringService {
    private static final int MAX_INTERVALS_PER_RULE_PER_RUN = 1_000;

    private final PointageRuleRepository ruleRepository;
    private final LogsRepository logsRepository;
    private final AlertsService alertsService;

    @Transactional
    public void evaluateDueRules(Instant now) {
        for (PointageRule rule : ruleRepository.findActiveForUpdate()) {
            evaluateRule(rule, now);
        }
    }

    private void evaluateRule(PointageRule rule, Instant now) {
        long periodMillis = rule.getPeriodMinutes() * 60_000L;
        long toleranceMillis = rule.getToleranceMinutes() * 60_000L;
        Instant anchor = rule.getMonitoringStartedAt();
        Instant cursor = rule.getLastEvaluatedAt();
        int intervalsProcessed = 0;

        while (intervalsProcessed < MAX_INTERVALS_PER_RULE_PER_RUN) {
            Interval interval = nextInterval(rule, anchor, cursor, periodMillis);
            if (interval.end().plusMillis(toleranceMillis).isAfter(now)) {
                break;
            }

            int expected = rule.getMode() == PointageMode.GLOBAL
                    ? rule.getRequiredCount()
                    : 1;
            long actual = logsRepository
                    .countByLocationId_IdAndStatusAndTimestampGreaterThanEqualAndTimestampLessThan(
                            rule.getLocation().getId(),
                            LogStatus.SUCCESS,
                            interval.start(),
                            interval.end());

            if (actual < expected) {
                String deduplicationKey = String.format(
                        "pointage:%d:%d:%d",
                        rule.getId(),
                        interval.start().toEpochMilli(),
                        interval.end().toEpochMilli());
                alertsService.createAutomaticAlert(
                        rule,
                        interval.start(),
                        interval.end(),
                        expected,
                        actual,
                        deduplicationKey);
            }

            cursor = interval.end();
            intervalsProcessed++;
        }

        rule.setLastEvaluatedAt(cursor);
    }

    private Interval nextInterval(
            PointageRule rule,
            Instant anchor,
            Instant cursor,
            long periodMillis) {
        if (rule.getMode() == PointageMode.GLOBAL) {
            return new Interval(cursor, cursor.plusMillis(periodMillis));
        }

        long elapsedMillis = Math.max(0, Duration.between(anchor, cursor).toMillis());
        long cycle = elapsedMillis / periodMillis;
        long offsetInCycle = elapsedMillis % periodMillis;
        int requiredCount = rule.getRequiredCount();
        int slot = (int) Math.min(
                requiredCount - 1L,
                (offsetInCycle * requiredCount) / periodMillis);
        long cycleStart = cycle * periodMillis;
        long slotStart = (slot * periodMillis) / requiredCount;
        long slotEnd = ((slot + 1L) * periodMillis) / requiredCount;

        return new Interval(
                anchor.plusMillis(cycleStart + slotStart),
                anchor.plusMillis(cycleStart + slotEnd));
    }

    private record Interval(Instant start, Instant end) {
    }
}
