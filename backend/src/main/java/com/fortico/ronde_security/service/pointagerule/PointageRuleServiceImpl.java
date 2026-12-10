package com.fortico.ronde_security.service.pointagerule;

import java.time.Instant;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.fortico.ronde_security.dtos.pointagerule.PointageRuleRequest;
import com.fortico.ronde_security.dtos.pointagerule.PointageRuleResponse;
import com.fortico.ronde_security.enums.PointageMode;
import com.fortico.ronde_security.model.Location;
import com.fortico.ronde_security.model.PointageRule;
import com.fortico.ronde_security.repo.AlertsRepository;
import com.fortico.ronde_security.repo.LocationRepository;
import com.fortico.ronde_security.repo.PointageRuleRepository;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PointageRuleServiceImpl implements PointageRuleService {
    private final PointageRuleRepository ruleRepository;
    private final LocationRepository locationRepository;
    private final AlertsRepository alertsRepository;

    @Override
    public List<PointageRuleResponse> getAll() {
        return ruleRepository.findAllByOrderByIdDesc()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    public PointageRuleResponse getById(Long id) {
        return toResponse(findRule(id));
    }

    @Override
    @Transactional
    public PointageRuleResponse create(PointageRuleRequest request) {
        validateInterval(request);
        Location location = findLocation(request.locationId());

        if (ruleRepository.existsByLocation_Id(location.getId())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Une règle de pointage existe déjà pour cet emplacement.");
        }

        PointageRule rule = new PointageRule();
        rule.setLocation(location);
        applyRequest(rule, request, true);
        return toResponse(ruleRepository.save(rule));
    }

    @Override
    @Transactional
    public PointageRuleResponse update(Long id, PointageRuleRequest request) {
        validateInterval(request);
        PointageRule rule = findRule(id);
        Location location = findLocation(request.locationId());

        if (!location.getId().equals(rule.getLocation().getId())
                && ruleRepository.existsByLocation_IdAndIdNot(location.getId(), id)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Une règle de pointage existe déjà pour cet emplacement.");
        }

        rule.setLocation(location);
        applyRequest(rule, request, true);
        return toResponse(ruleRepository.save(rule));
    }

    @Override
    @Transactional
    public PointageRuleResponse updateStatus(Long id, boolean active) {
        PointageRule rule = findRule(id);
        if (!Boolean.valueOf(active).equals(rule.getActive())) {
            rule.setActive(active);
            if (active) {
                resetMonitoringWindow(rule);
            }
        }
        return toResponse(ruleRepository.save(rule));
    }

    @Override
    @Transactional
    public void delete(Long id) {
        PointageRule rule = findRule(id);
        alertsRepository.clearPointageRuleReference(id);
        ruleRepository.delete(rule);
    }

    private void applyRequest(
            PointageRule rule,
            PointageRuleRequest request,
            boolean resetWindow) {
        rule.setRequiredCount(request.requiredCount());
        rule.setPeriodMinutes(request.periodMinutes());
        rule.setMode(request.mode());
        rule.setToleranceMinutes(request.toleranceMinutes());
        rule.setActive(request.active() == null || request.active());
        if (resetWindow) {
            resetMonitoringWindow(rule);
        }
    }

    private void resetMonitoringWindow(PointageRule rule) {
        Instant now = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MILLIS);
        rule.setMonitoringStartedAt(now);
        rule.setLastEvaluatedAt(now);
    }

    private void validateInterval(PointageRuleRequest request) {
        long periodMillis = request.periodMinutes() * 60_000L;
        if (request.mode() == PointageMode.DISTRIBUTED
                && periodMillis < request.requiredCount() * 1_000L) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La période doit permettre au moins une seconde par créneau distribué.");
        }
    }

    private PointageRule findRule(Long id) {
        return ruleRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException(
                        "Règle de pointage introuvable : " + id));
    }

    private Location findLocation(Long id) {
        return locationRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException(
                        "Emplacement introuvable : " + id));
    }

    private PointageRuleResponse toResponse(PointageRule rule) {
        Location location = rule.getLocation();
        return new PointageRuleResponse(
                rule.getId(),
                location.getId(),
                location.getName(),
                location.getCheckpointCode(),
                rule.getRequiredCount(),
                rule.getPeriodMinutes(),
                rule.getMode(),
                rule.getToleranceMinutes(),
                rule.getActive(),
                rule.getCreatedAt(),
                rule.getUpdatedAt());
    }
}
