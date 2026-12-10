package com.fortico.ronde_security.service.pointagerule;

import java.time.Instant;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import lombok.RequiredArgsConstructor;

@Component
@RequiredArgsConstructor
public class PointageMonitoringScheduler {
    private static final Logger logger = LoggerFactory.getLogger(PointageMonitoringScheduler.class);

    private final PointageMonitoringService monitoringService;

    @Scheduled(fixedDelayString = "${monitoring.pointage.fixed-delay-ms:60000}")
    public void monitorPointages() {
        try {
            monitoringService.evaluateDueRules(Instant.now());
        } catch (RuntimeException exception) {
            logger.error("Échec de la surveillance automatique des pointages.", exception);
        }
    }
}
