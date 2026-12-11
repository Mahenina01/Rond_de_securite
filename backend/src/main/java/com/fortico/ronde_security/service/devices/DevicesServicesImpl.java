
package com.fortico.ronde_security.service.devices;

import java.util.List;
import java.util.Objects;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fortico.ronde_security.dtos.devices.DeviceProvisioningResponse;
import com.fortico.ronde_security.dtos.devices.DevicesRequest;
import com.fortico.ronde_security.dtos.devices.DevicesResponse;
import com.fortico.ronde_security.exception.DuplicateResourceException;
import com.fortico.ronde_security.exception.ResourceInUseException;
import com.fortico.ronde_security.exception.ResourceNotFoundException;
import com.fortico.ronde_security.model.Agents;
import com.fortico.ronde_security.model.Devices;
import com.fortico.ronde_security.repo.AgentRepository;
import com.fortico.ronde_security.repo.DevicesRepository;
import com.fortico.ronde_security.repo.LocationRepository;
import com.fortico.ronde_security.repo.LogsRepository;
import com.fortico.ronde_security.service.dashboard.DeviceStatusHistoryService;
import com.fortico.ronde_security.utils.DeviceCryptoUtils;

@Service
@Transactional
public class DevicesServicesImpl implements DevicesService {

  private final DevicesRepository devicesRepository;
  private final AgentRepository agentRepository;
  private final LogsRepository logsRepository;
  private final LocationRepository locationRepository;
  private final DeviceStatusHistoryService deviceStatusHistoryService;
  private final DeviceCryptoUtils deviceCryptoUtils;

  public DevicesServicesImpl(
      DevicesRepository devicesRepository,
      AgentRepository agentRepository,
      LogsRepository logsRepository,
      LocationRepository locationRepository,
      DeviceStatusHistoryService deviceStatusHistoryService,
      DeviceCryptoUtils deviceCryptoUtils) {

    this.devicesRepository = devicesRepository;
    this.agentRepository = agentRepository;
    this.logsRepository = logsRepository;
    this.locationRepository = locationRepository;
    this.deviceStatusHistoryService = deviceStatusHistoryService;
    this.deviceCryptoUtils = deviceCryptoUtils;
  }

  // Création d'un nouvel appareil

  @Override
  public DeviceProvisioningResponse createDevice(DevicesRequest request) {

    if (devicesRepository.existsByDeviceCode(request.deviceCode())) {
      throw new DuplicateResourceException(
          "Un appareil utilise déjà ce code.");
    }

    Agents agent = agentRepository.findByName(request.nameAgent())
        .orElseThrow(() -> new ResourceNotFoundException(
            "Agent non trouvé."));

    String secret = deviceCryptoUtils.generateSecret();

    Devices device = new Devices();
    device.setDeviceCode(request.deviceCode());
    device.setKeyHash(deviceCryptoUtils.sha256Hex(secret));
    device.setKeyEncrypted(deviceCryptoUtils.encrypt(secret));
    device.setAgent(agent);
    device.setIsActive(false);

    Devices saved = devicesRepository.save(device);
    deviceStatusHistoryService.recordCreated(saved);
    activateAgent(agent);

    return new DeviceProvisioningResponse(
        saved.getId(),
        saved.getDeviceCode(),
        saved.getAgent().getAgentCode(),
        saved.getIsActive(),
        secret);
  }

  // Récupération de tous les appareils
  @Override
  @Transactional(readOnly = true)
  public List<DevicesResponse> getAllDevices() {
    return devicesRepository.findAll()
        .stream()
        .map(this::toDevicesResponse)
        .toList();
  }

  // Récupération par identifiant
  @Override
  @Transactional(readOnly = true)
  public DevicesResponse getDeviceById(Long id) {
    Devices device = findDeviceOrThrow(id);
    return toDevicesResponse(device);
  }

  // Mise à jour d'un appareil
  @Override
  public DevicesResponse updateDevice(
      Long id, DevicesRequest request) {

    Devices device = findDeviceOrThrow(id);

    if (devicesRepository.existsByDeviceCodeAndIdNot(
        request.deviceCode(), id)) {
      throw new DuplicateResourceException(
          "Un autre appareil utilise déjà ce code.");
    }

    Agents agent = request.nameAgent() == null || request.nameAgent().isBlank()
        ? null
        : agentRepository.findByName(request.nameAgent())
            .orElseThrow(() -> new ResourceNotFoundException(
                "Agent non trouvé."));

    Agents previousAgent = device.getAgent();
    device.setAgent(agent);
    device.setDeviceCode(request.deviceCode());

    Devices updated = devicesRepository.save(device);
    Long previousAgentId = previousAgent == null ? null : previousAgent.getId();
    Long updatedAgentId = agent == null ? null : agent.getId();

    if (!Objects.equals(previousAgentId, updatedAgentId)) {
      synchronizeAgentStatus(previousAgent);
      activateAgent(agent);
    }

    return toDevicesResponse(updated);
  }

  // Suppression d'un appareil
  @Override
  public void deleteDevice(Long id) {
    Devices device = findDeviceOrThrow(id);
    if (logsRepository.existsByDevice_Id(id)) {
      throw new ResourceInUseException(
          "Impossible de supprimer cet appareil : des logs y sont associés.");
    }
    if (locationRepository.existsByDevice_Id(id)) {
      throw new ResourceInUseException(
          "Impossible de supprimer cet appareil : des points de contrôle y sont associés.");
    }
    Agents agent = device.getAgent();
    deviceStatusHistoryService.recordDeleted(device);
    devicesRepository.delete(device);
    synchronizeAgentStatus(agent);
  }

  // Mise à jour du statut
  @Override
  public DevicesResponse updateDeviceStatus(
      Long id, Boolean isActive) {

    if (isActive == null) {
      throw new IllegalArgumentException(
          "Le statut ne peut pas être null.");
    }

    Devices device = findDeviceOrThrow(id);
    if (isActive && !locationRepository.existsByDevice_Id(id)) {
      throw new ResourceInUseException(
          "Impossible d'activer cet appareil : aucun point de contrôle ne lui est associé.");
    }

    if (!isActive.equals(device.getIsActive())) {
      device.setIsActive(isActive);
      Devices updatedDevice = devicesRepository.save(device);
      deviceStatusHistoryService.recordStatusChange(updatedDevice);
      return toDevicesResponse(updatedDevice);
    }

    return toDevicesResponse(device);
  }

  // Récupération par code
  @Override
  @Transactional(readOnly = true)
  public DevicesResponse getDeviceByCode(String deviceCode) {
    Devices device = devicesRepository.findByDeviceCode(deviceCode)
        .orElseThrow(() -> new ResourceNotFoundException(
            "Appareil non trouvé."));

    return toDevicesResponse(device);
  }

  // Récupération des appareils d'un agent
  @Override
  @Transactional(readOnly = true)
  public List<DevicesResponse> getDevicesByAgentCode(String agentCode) {
    return devicesRepository.findByAgent_AgentCode(agentCode)
        .stream()
        .map(this::toDevicesResponse)
        .toList();
  }

  private Devices findDeviceOrThrow(Long id) {
    return devicesRepository.findById(id)
        .orElseThrow(() -> new ResourceNotFoundException(
            "Appareil non trouvé."));
  }

  private void activateAgent(Agents agent) {
    if (agent != null && !Boolean.TRUE.equals(agent.getIsActive())) {
      agent.setIsActive(true);
      agentRepository.save(agent);
    }
  }

  private void synchronizeAgentStatus(Agents agent) {
    if (agent == null || agent.getId() == null) {
      return;
    }

    boolean shouldBeActive = !devicesRepository.findByAgent_Id(agent.getId()).isEmpty();
    if (Boolean.TRUE.equals(agent.getIsActive()) != shouldBeActive) {
      agent.setIsActive(shouldBeActive);
      agentRepository.save(agent);
    }
  }

  private DevicesResponse toDevicesResponse(Devices device) {
    return new DevicesResponse(
        device.getId(),
        device.getDeviceCode(),
        device.getAgent() == null ? null : device.getAgent().getAgentCode(),
        device.getIsActive());
  }
}
