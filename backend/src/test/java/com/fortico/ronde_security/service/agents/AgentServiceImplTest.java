package com.fortico.ronde_security.service.agents;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.fortico.ronde_security.dtos.agent.AgentRequest;
import com.fortico.ronde_security.exception.ResourceInUseException;
import com.fortico.ronde_security.model.Agents;
import com.fortico.ronde_security.model.Devices;
import com.fortico.ronde_security.repo.AlertsRepository;
import com.fortico.ronde_security.repo.AgentRepository;
import com.fortico.ronde_security.repo.DevicesRepository;
import com.fortico.ronde_security.repo.LogsRepository;

@ExtendWith(MockitoExtension.class)
class AgentServiceImplTest {
    @Mock
    private AgentRepository agentRepository;

    @Mock
    private AlertsRepository alertsRepository;

    @Mock
    private DevicesRepository devicesRepository;

    @Mock
    private LogsRepository logsRepository;

    @InjectMocks
    private AgentServiceImpl agentService;

    @Test
    void newlyCreatedAgentStartsInactiveUntilADeviceIsAssigned() {
        when(agentRepository.save(any(Agents.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response = agentService.create(
                new AgentRequest("AG-12", "Agent test", null));

        assertFalse(response.isActive());
    }

    @Test
    void cannotActivateAnAgentWithoutAnAssignedDevice() {
        long agentId = 12L;
        Agents agent = new Agents();
        agent.setId(agentId);
        agent.setIsActive(false);
        when(agentRepository.findById(agentId)).thenReturn(Optional.of(agent));
        when(devicesRepository.findByAgent_Id(agentId)).thenReturn(List.of());

        assertThrows(
                ResourceInUseException.class,
                () -> agentService.updateStatus(agentId, true));

        assertFalse(agent.getIsActive());
    }

    @Test
    void deletingAgentKeepsDevicesAndRemovesTheirAssignment() {
        long agentId = 12L;
        Agents agent = new Agents();
        agent.setId(agentId);
        Devices device = new Devices();
        device.setId(34L);
        device.setAgent(agent);

        when(agentRepository.findById(agentId)).thenReturn(Optional.of(agent));
        when(devicesRepository.findByAgent_Id(agentId)).thenReturn(List.of(device));

        agentService.delete(agentId);

        assertNull(device.getAgent());
        verify(devicesRepository).saveAll(List.of(device));
        verify(logsRepository).deleteByDevice_Agent_Id(agentId);
        verify(agentRepository).delete(agent);
    }
}
