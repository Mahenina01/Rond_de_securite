package com.fortico.ronde_security.service.devices;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.fortico.ronde_security.dtos.devices.DevicesRequest;
import com.fortico.ronde_security.exception.ResourceInUseException;
import com.fortico.ronde_security.model.Agents;
import com.fortico.ronde_security.model.Devices;
import com.fortico.ronde_security.repo.AgentRepository;
import com.fortico.ronde_security.repo.DevicesRepository;
import com.fortico.ronde_security.repo.LocationRepository;
import com.fortico.ronde_security.repo.LogsRepository;
import com.fortico.ronde_security.service.dashboard.DeviceStatusHistoryService;
import com.fortico.ronde_security.utils.DeviceCryptoUtils;

@ExtendWith(MockitoExtension.class)
class DevicesServicesImplTest {
    @Mock
    private DevicesRepository devicesRepository;

    @Mock
    private AgentRepository agentRepository;

    @Mock
    private LogsRepository logsRepository;

    @Mock
    private LocationRepository locationRepository;

    @Mock
    private DeviceStatusHistoryService deviceStatusHistoryService;

    @Mock
    private DeviceCryptoUtils deviceCryptoUtils;

    @InjectMocks
    private DevicesServicesImpl devicesService;

    @Test
    void createdDeviceStartsInactiveAndActivatesItsAssignedAgent() {
        Agents agent = new Agents();
        agent.setId(12L);
        agent.setAgentCode("AG-12");
        agent.setName("Agent test");
        agent.setIsActive(false);

        when(agentRepository.findByName("Agent test")).thenReturn(Optional.of(agent));
        when(deviceCryptoUtils.generateSecret()).thenReturn("secret");
        when(deviceCryptoUtils.sha256Hex("secret")).thenReturn("hash");
        when(deviceCryptoUtils.encrypt("secret")).thenReturn("encrypted");
        when(devicesRepository.save(any(Devices.class))).thenAnswer(invocation -> {
            Devices device = invocation.getArgument(0);
            device.setId(34L);
            return device;
        });

        var response = devicesService.createDevice(
                new DevicesRequest("PN-000001", "Agent test"));

        assertFalse(response.isActive());
        assertTrue(agent.getIsActive());
        verify(agentRepository).save(agent);
        verify(deviceStatusHistoryService).recordCreated(any(Devices.class));
    }

    @Test
    void updateWithoutAgentUnassignsDeviceAndReturnsNullAgentCode() {
        long deviceId = 34L;
        Agents previousAgent = new Agents();
        previousAgent.setId(12L);
        previousAgent.setIsActive(true);
        Devices device = new Devices();
        device.setId(deviceId);
        device.setDeviceCode("DEVICE-34");
        device.setAgent(previousAgent);
        device.setIsActive(true);

        when(devicesRepository.findById(deviceId)).thenReturn(Optional.of(device));
        when(devicesRepository.save(device)).thenReturn(device);
        when(devicesRepository.findByAgent_Id(12L)).thenReturn(List.of());

        var response = devicesService.updateDevice(
                deviceId,
                new DevicesRequest("DEVICE-34", ""));

        assertNull(device.getAgent());
        assertNull(response.agentCode());
        assertFalse(previousAgent.getIsActive());
        verify(devicesRepository).save(device);
        verify(agentRepository).save(previousAgent);
    }

    @Test
    void cannotActivateDeviceWithoutAnAssignedCheckpoint() {
        long deviceId = 34L;
        Devices device = new Devices();
        device.setId(deviceId);
        device.setIsActive(false);
        when(devicesRepository.findById(deviceId)).thenReturn(Optional.of(device));
        when(locationRepository.existsByDevice_Id(deviceId)).thenReturn(false);

        assertThrows(
                ResourceInUseException.class,
                () -> devicesService.updateDeviceStatus(deviceId, true));

        assertFalse(device.getIsActive());
    }

    @Test
    void deleteRejectsDevicesUsedByCheckpoints() {
        long deviceId = 34L;
        Devices device = new Devices();
        device.setId(deviceId);
        device.setDeviceCode("DEVICE-34");

        when(devicesRepository.findById(deviceId)).thenReturn(Optional.of(device));
        when(locationRepository.existsByDevice_Id(deviceId)).thenReturn(true);

        assertThrows(
                ResourceInUseException.class,
                () -> devicesService.deleteDevice(deviceId));

        verify(devicesRepository, never()).delete(device);
    }
}
