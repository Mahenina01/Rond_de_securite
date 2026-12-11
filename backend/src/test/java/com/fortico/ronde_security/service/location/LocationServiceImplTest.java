package com.fortico.ronde_security.service.location;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.ArgumentMatchers.any;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.fortico.ronde_security.model.Departement;
import com.fortico.ronde_security.model.Devices;
import com.fortico.ronde_security.model.Location;
import com.fortico.ronde_security.model.PointageRule;
import com.fortico.ronde_security.repo.AlertsRepository;
import com.fortico.ronde_security.repo.DepartementRepository;
import com.fortico.ronde_security.repo.DevicesRepository;
import com.fortico.ronde_security.repo.LocationRepository;
import com.fortico.ronde_security.repo.LogsRepository;
import com.fortico.ronde_security.repo.PointageRuleRepository;
import com.fortico.ronde_security.dtos.location.LocationRequest;
import com.fortico.ronde_security.exception.DuplicateResourceException;
import com.fortico.ronde_security.service.dashboard.DeviceStatusHistoryService;

@ExtendWith(MockitoExtension.class)
class LocationServiceImplTest {
    @Mock
    private LocationRepository locationRepository;

    @Mock
    private DevicesRepository devicesRepository;

    @Mock
    private DepartementRepository departementRepository;

    @Mock
    private AlertsRepository alertsRepository;

    @Mock
    private LogsRepository logsRepository;

    @Mock
    private PointageRuleRepository pointageRuleRepository;

    @Mock
    private DeviceStatusHistoryService deviceStatusHistoryService;

    @InjectMocks
    private LocationServiceImpl locationService;

    @Test
    void getAllIncludesDepartmentDetailsForEachLocation() {
        Departement departement = new Departement();
        departement.setId(8L);
        departement.setNom("Sécurité");

        Location location = new Location();
        location.setId(12L);
        location.setCheckpointCode("CP-12");
        location.setName("Entrée");
        location.setDepartement(departement);

        when(locationRepository.findAllWithDeviceAndDepartement())
                .thenReturn(List.of(location));

        var result = locationService.getAll().getFirst();

        assertEquals(8L, result.departmentId());
        assertEquals("Sécurité", result.departmentName());
    }

    @Test
    void createAssignsTheSelectedDeviceAndDepartment() {
        Departement departement = new Departement();
        departement.setId(8L);
        departement.setNom("Sécurité");
        Devices device = new Devices();
        device.setId(4L);
        device.setDeviceCode("DEV-04");
        device.setIsActive(false);

        when(locationRepository.findByDepartement_Id(8L)).thenReturn(List.of());
        when(devicesRepository.findById(4L)).thenReturn(Optional.of(device));
        when(departementRepository.findById(8L)).thenReturn(Optional.of(departement));
        when(locationRepository.existsByDevice_Id(4L)).thenReturn(false, true);
        when(devicesRepository.save(device)).thenReturn(device);
        when(locationRepository.save(any(Location.class))).thenAnswer(invocation -> {
            Location saved = invocation.getArgument(0);
            saved.setId(12L);
            return saved;
        });

        var response = locationService.create(
                new LocationRequest("CP-12", " Entrée ", 4L, 8L));

        assertEquals(4L, response.deviceId());
        assertEquals("DEV-04", response.deviceCode());
        assertEquals(8L, response.departmentId());
        assertTrue(device.getIsActive());
        verify(deviceStatusHistoryService).recordStatusChange(device);
    }

    @Test
    void changingCheckpointDeviceUpdatesBothDeviceStatuses() {
        Departement departement = new Departement();
        departement.setId(8L);
        departement.setNom("Sécurité");

        Devices previousDevice = new Devices();
        previousDevice.setId(4L);
        previousDevice.setIsActive(true);
        Devices nextDevice = new Devices();
        nextDevice.setId(5L);
        nextDevice.setDeviceCode("DEV-05");
        nextDevice.setIsActive(false);

        Location location = new Location();
        location.setId(12L);
        location.setCheckpointCode("CP-12");
        location.setName("Entrée");
        location.setDevice(previousDevice);
        location.setDepartement(departement);

        when(locationRepository.findById(12L)).thenReturn(Optional.of(location));
        when(locationRepository.findByDepartement_Id(8L)).thenReturn(List.of(location));
        when(devicesRepository.findById(5L)).thenReturn(Optional.of(nextDevice));
        when(departementRepository.findById(8L)).thenReturn(Optional.of(departement));
        when(locationRepository.save(location)).thenReturn(location);
        when(locationRepository.existsByDevice_Id(4L)).thenReturn(false);
        when(locationRepository.existsByDevice_Id(5L)).thenReturn(true);
        when(devicesRepository.save(any(Devices.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        locationService.update(
                12L,
                new LocationRequest("CP-12", "Entrée", 5L, 8L));

        assertFalse(previousDevice.getIsActive());
        assertTrue(nextDevice.getIsActive());
        verify(deviceStatusHistoryService).recordStatusChange(previousDevice);
        verify(deviceStatusHistoryService).recordStatusChange(nextDevice);
    }

    @Test
    void createRejectsANameAlreadyUsedInTheSelectedDepartment() {
        Location existing = new Location();
        existing.setId(10L);
        existing.setName("Parking");

        when(locationRepository.findByDepartement_Id(8L))
                .thenReturn(List.of(existing));

        assertThrows(
                DuplicateResourceException.class,
                () -> locationService.create(
                        new LocationRequest("CP-12", " parking ", 4L, 8L)));

        verifyNoInteractions(devicesRepository, departementRepository);
    }

    @Test
    void createRejectsADeviceAlreadyAssignedToAnotherCheckpoint() {
        Devices device = new Devices();
        device.setId(4L);
        when(locationRepository.findByDepartement_Id(8L)).thenReturn(List.of());
        when(devicesRepository.findById(4L)).thenReturn(Optional.of(device));
        when(locationRepository.existsByDevice_Id(4L)).thenReturn(true);

        assertThrows(
                DuplicateResourceException.class,
                () -> locationService.create(
                        new LocationRequest("CP-12", "Entrée", 4L, 8L)));

        verify(locationRepository, never()).save(any(Location.class));
        verifyNoInteractions(departementRepository);
    }

    @Test
    void deleteWithLogsArchivesLocationAndDisablesItsRule() {
        assertAssociatedLocationIsArchived(true, false);
    }

    @Test
    void deleteWithAlertsArchivesLocationAndDisablesItsRule() {
        assertAssociatedLocationIsArchived(false, true);
    }

    @Test
    void deleteWithoutAssociatedHistoryRemovesLocationAndItsRule() {
        Location location = new Location();
        location.setId(12L);
        when(locationRepository.findById(12L)).thenReturn(Optional.of(location));
        when(logsRepository.existsByLocationId_Id(12L)).thenReturn(false);
        when(alertsRepository.existsByLocationId_Id(12L)).thenReturn(false);

        locationService.delete(12L);

        verify(pointageRuleRepository).deleteByLocation_Id(12L);
        verify(locationRepository).delete(location);
    }

    private void assertAssociatedLocationIsArchived(
            boolean hasLogs,
            boolean hasAlerts) {
        Location location = new Location();
        location.setId(12L);
        location.setIsActive(true);
        PointageRule rule = new PointageRule();
        rule.setActive(true);

        when(locationRepository.findById(12L)).thenReturn(Optional.of(location));
        if (hasLogs) {
            when(logsRepository.existsByLocationId_Id(12L)).thenReturn(true);
        }
        if (hasAlerts) {
            when(alertsRepository.existsByLocationId_Id(12L)).thenReturn(true);
        }
        when(pointageRuleRepository.findByLocation_Id(12L))
                .thenReturn(Optional.of(rule));

        locationService.delete(12L);

        assertFalse(location.getIsActive());
        assertFalse(rule.getActive());
        verify(locationRepository).save(location);
        verify(locationRepository, never()).delete(location);
        verify(pointageRuleRepository).save(rule);
        verify(pointageRuleRepository, never()).deleteByLocation_Id(12L);
    }
}
