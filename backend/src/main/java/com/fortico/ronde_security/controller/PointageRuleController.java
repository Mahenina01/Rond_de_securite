package com.fortico.ronde_security.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.fortico.ronde_security.dtos.pointagerule.PointageRuleRequest;
import com.fortico.ronde_security.dtos.pointagerule.PointageRuleResponse;
import com.fortico.ronde_security.service.pointagerule.PointageRuleService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/pointage-rules")
@RequiredArgsConstructor
public class PointageRuleController {
    private final PointageRuleService ruleService;

    @GetMapping
    public List<PointageRuleResponse> getAll() {
        return ruleService.getAll();
    }

    @GetMapping("/{id}")
    public PointageRuleResponse getById(@PathVariable Long id) {
        return ruleService.getById(id);
    }

    @PostMapping
    public ResponseEntity<PointageRuleResponse> create(
            @Valid @RequestBody PointageRuleRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ruleService.create(request));
    }

    @PutMapping("/{id}")
    public PointageRuleResponse update(
            @PathVariable Long id,
            @Valid @RequestBody PointageRuleRequest request) {
        return ruleService.update(id, request);
    }

    @PatchMapping("/{id}/status")
    public PointageRuleResponse updateStatus(
            @PathVariable Long id,
            @RequestParam boolean active) {
        return ruleService.updateStatus(id, active);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        ruleService.delete(id);
    }
}
