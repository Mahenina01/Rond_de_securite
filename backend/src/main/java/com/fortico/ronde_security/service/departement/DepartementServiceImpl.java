package com.fortico.ronde_security.service.departement;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fortico.ronde_security.dtos.departement.DepartementDetailsResponse;
import com.fortico.ronde_security.dtos.departement.DepartementLocationResponse;
import com.fortico.ronde_security.dtos.departement.DepartementRequest;
import com.fortico.ronde_security.dtos.departement.DepartementResponse;
import com.fortico.ronde_security.exception.DuplicateResourceException;
import com.fortico.ronde_security.exception.ResourceNotFoundException;
import com.fortico.ronde_security.model.Departement;
import com.fortico.ronde_security.model.Location;
import com.fortico.ronde_security.repo.DepartementRepository;
import com.fortico.ronde_security.repo.LocationRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
@Transactional
public class DepartementServiceImpl implements DepartementService {
    private final DepartementRepository departementRepository;
    private final LocationRepository locationRepository;

    @Override
    @Transactional(readOnly = true)
    public List<DepartementResponse> getAll() {
        return departementRepository.findAllWithLocationCount();
    }

    @Override
    @Transactional(readOnly = true)
    public DepartementDetailsResponse getById(Long id) {
        return toDetailsResponse(findDepartement(id));
    }

    @Override
    public DepartementDetailsResponse create(DepartementRequest request) {
        Departement departement = new Departement();
        applyRequest(departement, request, true);
        Departement saved = departementRepository.save(departement);

        if (request.locationIds() != null) {
            replaceLocations(saved, request.locationIds());
        }

        return toDetailsResponse(saved);
    }

    @Override
    public DepartementDetailsResponse update(Long id, DepartementRequest request) {
        Departement departement = findDepartement(id);
        applyRequest(departement, request, false);
        Departement saved = departementRepository.save(departement);

        if (request.locationIds() != null) {
            replaceLocations(saved, request.locationIds());
        }

        return toDetailsResponse(saved);
    }

    @Override
    public DepartementResponse changeStatus(Long id, boolean active) {
        Departement departement = findDepartement(id);
        departement.setIsActive(active);
        return toSummaryResponse(departementRepository.save(departement));
    }

    @Override
    public void delete(Long id) {
        Departement departement = findDepartement(id);
        List<Location> locations = locationRepository.findByDepartement_Id(id);
        locations.forEach(location -> location.setDepartement(null));
        locationRepository.saveAllAndFlush(locations);
        departementRepository.delete(departement);
    }

    @Override
    public DepartementDetailsResponse addLocations(Long id, List<Long> locationIds) {
        Departement departement = findDepartement(id);
        Set<Long> combinedIds = new LinkedHashSet<>();
        locationRepository.findByDepartement_Id(id)
                .forEach(location -> combinedIds.add(location.getId()));
        combinedIds.addAll(locationIds);
        replaceLocations(departement, new ArrayList<>(combinedIds));
        return toDetailsResponse(departement);
    }

    @Override
    public DepartementDetailsResponse removeLocation(Long id, Long locationId) {
        Departement departement = findDepartement(id);
        Location location = locationRepository.findById(locationId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Point de contrôle introuvable : " + locationId));

        if (location.getDepartement() == null
                || !location.getDepartement().getId().equals(id)) {
            throw new ResourceNotFoundException(
                    "Ce point de contrôle n'appartient pas à ce département.");
        }

        location.setDepartement(null);
        locationRepository.save(location);
        markModified(departement);
        return toDetailsResponse(departement);
    }

    private void applyRequest(
            Departement departement,
            DepartementRequest request,
            boolean creating) {
        departement.setNom(request.nom().trim());
        departement.setDescription(
                request.description() == null || request.description().isBlank()
                        ? null
                        : request.description().trim());
        departement.setLieu(request.lieu().trim());

        if (request.isActive() != null) {
            departement.setIsActive(request.isActive());
        } else if (creating) {
            departement.setIsActive(true);
        }
    }

    private void replaceLocations(Departement departement, List<Long> locationIds) {
        Set<Long> uniqueIds = new LinkedHashSet<>(locationIds);
        List<Location> selectedLocations = locationRepository.findAllById(uniqueIds);
        if (selectedLocations.size() != uniqueIds.size()) {
            Set<Long> foundIds = new LinkedHashSet<>();
            selectedLocations.forEach(location -> foundIds.add(location.getId()));
            uniqueIds.removeAll(foundIds);
            throw new ResourceNotFoundException(
                    "Points de contrôle introuvables : " + uniqueIds);
        }
        ensureUniqueLocationNames(selectedLocations);

        Map<Long, Location> locationsToSave = new LinkedHashMap<>();
        Map<Long, Departement> previousDepartements = new LinkedHashMap<>();
        locationRepository.findByDepartement_Id(departement.getId()).forEach(location -> {
            if (!uniqueIds.contains(location.getId())) {
                location.setDepartement(null);
                locationsToSave.put(location.getId(), location);
            }
        });

        selectedLocations.forEach(location -> {
            Departement previousDepartement = location.getDepartement();
            if (previousDepartement != null
                    && !previousDepartement.getId().equals(departement.getId())) {
                previousDepartements.put(previousDepartement.getId(), previousDepartement);
            }
            location.setDepartement(departement);
            locationsToSave.put(location.getId(), location);
        });

        locationRepository.saveAll(locationsToSave.values());
        previousDepartements.values().forEach(this::markModified);
        markModified(departement);
    }

    private void ensureUniqueLocationNames(List<Location> locations) {
        Set<String> normalizedNames = new HashSet<>();
        for (Location location : locations) {
            String normalizedName = location.getName().trim().toLowerCase(Locale.ROOT);
            if (!normalizedNames.add(normalizedName)) {
                throw new DuplicateResourceException(
                        "Un point de contrôle portant ce nom existe déjà dans ce département.");
            }
        }
    }

    private void markModified(Departement departement) {
        departement.setUpdatedAt(LocalDateTime.now());
        departementRepository.save(departement);
    }

    private Departement findDepartement(Long id) {
        return departementRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Département introuvable : " + id));
    }

    private DepartementDetailsResponse toDetailsResponse(Departement departement) {
        List<DepartementLocationResponse> locations = locationRepository
                .findByDepartement_Id(departement.getId())
                .stream()
                .map(location -> new DepartementLocationResponse(
                        location.getId(),
                        location.getCheckpointCode(),
                        location.getName(),
                        location.getDevice() == null ? null : location.getDevice().getDeviceCode(),
                        location.getIsActive()))
                .toList();

        return new DepartementDetailsResponse(
                departement.getId(),
                departement.getNom(),
                departement.getDescription(),
                departement.getLieu(),
                departement.getIsActive(),
                departement.getCreatedAt(),
                departement.getUpdatedAt(),
                locations.size(),
                locations);
    }

    private DepartementResponse toSummaryResponse(Departement departement) {
        return new DepartementResponse(
                departement.getId(),
                departement.getNom(),
                departement.getDescription(),
                departement.getLieu(),
                departement.getIsActive(),
                departement.getCreatedAt(),
                departement.getUpdatedAt(),
                locationRepository.findByDepartement_Id(departement.getId()).size());
    }
}
