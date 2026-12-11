package com.fortico.ronde_security.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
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

import com.fortico.ronde_security.dtos.departement.DepartementDetailsResponse;
import com.fortico.ronde_security.dtos.departement.DepartementRequest;
import com.fortico.ronde_security.dtos.departement.DepartementResponse;
import com.fortico.ronde_security.dtos.departement.LocationAssignmentRequest;
import com.fortico.ronde_security.service.departement.DepartementService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/departements")
@RequiredArgsConstructor
@Validated
public class DepartementController {
    private final DepartementService departementService;

    @GetMapping
    public List<DepartementResponse> getAll() {
        return departementService.getAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DepartementDetailsResponse create(
            @Valid @RequestBody DepartementRequest request) {
        return departementService.create(request);
    }

    @GetMapping("/{id}")
    public DepartementDetailsResponse getById(
            @PathVariable @Positive Long id) {
        return departementService.getById(id);
    }

    @PutMapping("/{id}")
    public DepartementDetailsResponse update(
            @PathVariable @Positive Long id,
            @Valid @RequestBody DepartementRequest request) {
        return departementService.update(id, request);
    }

    @PatchMapping("/{id}/status")
    public DepartementResponse changeStatus(
            @PathVariable @Positive Long id,
            @RequestParam boolean isActive) {
        return departementService.changeStatus(id, isActive);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable @Positive Long id) {
        departementService.delete(id);
    }

    @PostMapping("/{id}/locations")
    public DepartementDetailsResponse addLocations(
            @PathVariable @Positive Long id,
            @Valid @RequestBody LocationAssignmentRequest request) {
        return departementService.addLocations(id, request.locationIds());
    }

    @DeleteMapping("/{id}/locations/{locationId}")
    public DepartementDetailsResponse removeLocation(
            @PathVariable @Positive Long id,
            @PathVariable @Positive Long locationId) {
        return departementService.removeLocation(id, locationId);
    }
}
