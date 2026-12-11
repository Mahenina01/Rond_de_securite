package com.fortico.ronde_security.service.location;

import com.fortico.ronde_security.dtos.location.LocationRequest;
import com.fortico.ronde_security.dtos.location.LocationResponse;
import com.fortico.ronde_security.exception.ResourceNotFoundException;
import com.fortico.ronde_security.exception.DuplicateResourceException;

import com.fortico.ronde_security.repo.AlertsRepository;
import com.fortico.ronde_security.repo.DepartementRepository;
import com.fortico.ronde_security.repo.DevicesRepository;
import com.fortico.ronde_security.repo.LocationRepository;
import com.fortico.ronde_security.repo.LogsRepository;
import com.fortico.ronde_security.repo.PointageRuleRepository;
import com.fortico.ronde_security.service.dashboard.DeviceStatusHistoryService;

import com.fortico.ronde_security.model.Departement;
import com.fortico.ronde_security.model.Devices;
import com.fortico.ronde_security.model.Location;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
@Transactional
public class LocationServiceImpl implements LocationService {

    private final LocationRepository locationRepository;
    private final DevicesRepository devicesRepository;
    private final DepartementRepository departementRepository;
    private final AlertsRepository alertsRepository;
    private final LogsRepository logsRepository;
    private final PointageRuleRepository pointageRuleRepository;
    private final DeviceStatusHistoryService deviceStatusHistoryService;

    @Override
    public LocationResponse create(LocationRequest request) {

        String code = request.checkpointCode().trim();

        if (locationRepository.existsByCheckpointCode(code)) {
            throw new DuplicateResourceException(
                    "Ce code de point de contrôle existe déjà : " + code);
        }

        String name = request.name().trim();
        ensureNameIsUnique(name, request.departmentId(), null);
        Devices device = findDevice(request.deviceId());
        ensureDeviceAvailable(device.getId(), null);
        Departement departement = findDepartement(request.departmentId());

        Location location = Location.builder()
                .checkpointCode(code)
                .name(name)
                .device(device)
                .departement(departement)
                .isActive(true)
                .build();

        Location saved = locationRepository.save(location);
        synchronizeDeviceStatus(device);

        return toResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<LocationResponse> getAll() {

        return locationRepository.findAllWithDeviceAndDepartement()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public LocationResponse findById(Long id) {

        return toResponse(findLocation(id));
    }

    @Override
    public LocationResponse update(
            Long id,
            LocationRequest request) {

        Location location = findLocation(id);

        String code = request.checkpointCode().trim();

        if (locationRepository.existsByCheckpointCodeAndIdNot(code, id)) {
            throw new DuplicateResourceException(
                    "Ce code est déjà utilisé : " + code);
        }

        String name = request.name().trim();
        ensureNameIsUnique(name, request.departmentId(), id);
        Devices device = findDevice(request.deviceId());
        ensureDeviceAvailable(device.getId(), id);
        Departement departement = findDepartement(request.departmentId());
        Devices previousDevice = location.getDevice();

        location.setCheckpointCode(code);
        location.setName(name);
        location.setDevice(device);
        location.setDepartement(departement);

        Location updated = locationRepository.save(location);
        if (!sameDevice(previousDevice, device)) {
            synchronizeDeviceStatus(previousDevice);
            synchronizeDeviceStatus(device);
        }

        return toResponse(updated);
    }

    @Override
    public LocationResponse changeStatus(
            Long id,
            boolean active) {

        Location location = findLocation(id);

        location.setIsActive(active);

        return toResponse(locationRepository.save(location));
    }

    @Override
    public LocationResponse assignDevice(
            Long locationId,
            Long deviceId) {

        Location location = findLocation(locationId);
        Devices previousDevice = location.getDevice();
        Devices device = findDevice(deviceId);
        ensureDeviceAvailable(device.getId(), locationId);
        location.setDevice(device);

        Location updated = locationRepository.save(location);
        if (!sameDevice(previousDevice, device)) {
            synchronizeDeviceStatus(previousDevice);
            synchronizeDeviceStatus(device);
        }

        return toResponse(updated);
    }

    @Override
    @Transactional(readOnly = true)
    public List<LocationResponse> findByDevice(Long deviceId) {

        findDevice(deviceId);

        return locationRepository.findByDevice_Id(deviceId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<LocationResponse> search(String name) {

        return locationRepository
                .findByNameContainingIgnoreCase(name.trim())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    public void delete(Long id) {

        Location location = findLocation(id);

        boolean hasLogs = logsRepository.existsByLocationId_Id(id);
        boolean hasAlerts = alertsRepository.existsByLocationId_Id(id);

        if (hasLogs || hasAlerts) {
            location.setIsActive(false);
            pointageRuleRepository.findByLocation_Id(id).ifPresent(rule -> {
                rule.setActive(false);
                pointageRuleRepository.save(rule);
            });
            locationRepository.save(location);
            return;
        }

        Devices device = location.getDevice();
        pointageRuleRepository.deleteByLocation_Id(id);
        locationRepository.delete(location);
        synchronizeDeviceStatus(device);
    }

    private Location findLocation(Long id) {

        return locationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Emplacement introuvable : " + id));
    }

    private Devices findDevice(Long deviceId) {
        return devicesRepository.findById(deviceId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Appareil introuvable : " + deviceId));
    }

    private Departement findDepartement(Long departmentId) {
        return departementRepository.findById(departmentId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Département introuvable : " + departmentId));
    }

    private void ensureDeviceAvailable(Long deviceId, Long excludedLocationId) {
        boolean assigned = excludedLocationId == null
                ? locationRepository.existsByDevice_Id(deviceId)
                : locationRepository.existsByDevice_IdAndIdNot(deviceId, excludedLocationId);

        if (assigned) {
            throw new DuplicateResourceException(
                    "Cet appareil est déjà associé à un autre point de contrôle.");
        }
    }

    private boolean sameDevice(Devices first, Devices second) {
        Long firstId = first == null ? null : first.getId();
        Long secondId = second == null ? null : second.getId();
        return Objects.equals(firstId, secondId);
    }

    private void synchronizeDeviceStatus(Devices device) {
        if (device == null || device.getId() == null) {
            return;
        }

        boolean shouldBeActive = locationRepository.existsByDevice_Id(device.getId());
        if (Boolean.TRUE.equals(device.getIsActive()) != shouldBeActive) {
            device.setIsActive(shouldBeActive);
            Devices updated = devicesRepository.save(device);
            deviceStatusHistoryService.recordStatusChange(updated);
        }
    }

    private void ensureNameIsUnique(String name, Long departmentId, Long excludedLocationId) {
        boolean duplicateName = locationRepository.findByDepartement_Id(departmentId)
                .stream()
                .anyMatch(location ->
                        !Objects.equals(location.getId(), excludedLocationId)
                                && location.getName().trim().equalsIgnoreCase(name));

        if (duplicateName) {
            throw new DuplicateResourceException(
                    "Un point de contrôle portant ce nom existe déjà dans ce département.");
        }
    }

    private LocationResponse toResponse(Location location) {

        Long deviceId = null;
        String deviceCode = null;
        Long departmentId = null;
        String departmentName = null;

        if (location.getDevice() != null) {
            deviceId = location.getDevice().getId();
            deviceCode = location.getDevice().getDeviceCode();
        }

        if (location.getDepartement() != null) {
            departmentId = location.getDepartement().getId();
            departmentName = location.getDepartement().getNom();
        }

        return new LocationResponse(
                location.getId(),
                location.getCheckpointCode(),
                location.getName(),
                deviceId,
                deviceCode,
                location.getIsActive(),
                departmentId,
                departmentName);
    }
}