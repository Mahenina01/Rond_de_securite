package com.fortico.ronde_security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import com.fortico.ronde_security.model.Departement;
import com.fortico.ronde_security.model.Devices;
import com.fortico.ronde_security.model.Location;
import com.fortico.ronde_security.repo.DepartementRepository;
import com.fortico.ronde_security.repo.DevicesRepository;
import com.fortico.ronde_security.repo.LocationRepository;
import com.fortico.ronde_security.service.dashboard.WeeklyPassageService;
import com.fortico.ronde_security.service.dashboard.DashboardStatsService;

@SpringBootTest
class RondeSecurityApplicationTests {

	@Autowired
	private WeeklyPassageService weeklyPassageService;

	@Autowired
	private DashboardStatsService dashboardStatsService;

	@Autowired
	private RequestMappingHandlerMapping requestMappingHandlerMapping;

	@Autowired
	private DevicesRepository devicesRepository;

	@Autowired
	private DepartementRepository departementRepository;

	@Autowired
	private LocationRepository locationRepository;

	@Test
	void contextLoads() {
	}

	@Test
	void weeklyPassagesIncludeSevenUtcDays() {
		var passages = weeklyPassageService.getWeeklyPassages();
		LocalDate today = LocalDate.now(ZoneOffset.UTC);

		assertEquals(7, passages.size());
		assertEquals(today.minusDays(6), passages.get(0).date());
		assertEquals(today, passages.get(6).date());
		assertEquals("Aujourd'hui", passages.get(6).day());
	}

	@Test
	void dashboardStatsAreCalculated() {
		var stats = dashboardStatsService.getStats();

		assertEquals(LocalDate.now(ZoneOffset.UTC), stats.date());
		org.junit.jupiter.api.Assertions.assertTrue(stats.confirmedRoundsToday() >= 0);
		org.junit.jupiter.api.Assertions.assertTrue(stats.activeDevices() >= 0);
		if (stats.successRatePercent() != null) {
			org.junit.jupiter.api.Assertions.assertTrue(
					stats.successRatePercent() >= 0 && stats.successRatePercent() <= 100);
		}
	}

	@Test
	void deviceDeleteSupportsTheResourcePath() {
		boolean resourceDeleteRouteRegistered = requestMappingHandlerMapping
				.getHandlerMethods()
				.keySet()
				.stream()
				.anyMatch(
						mapping -> mapping.getMethodsCondition().getMethods().contains(RequestMethod.DELETE)
								&& mapping.getPatternValues().contains("/api/v1/devices/{id}"));

		assertTrue(resourceDeleteRouteRegistered);
	}

	@Test
	@Transactional
	void devicesCanBeStoredWithoutAnAgent() {
		Devices device = new Devices();
		device.setDeviceCode("UNASSIGNED-" + UUID.randomUUID());
		device.setKeyHash("0".repeat(64));
		device.setIsActive(false);

		Devices savedDevice = devicesRepository.saveAndFlush(device);

		assertNull(savedDevice.getAgent());
		assertFalse(savedDevice.getIsActive());
	}

	@Test
	@Transactional
	void checkpointNameIsUniqueWithinItsDepartment() {
		Departement departement = new Departement();
		departement.setNom("Checkpoint test " + UUID.randomUUID());
		departement.setLieu("Test");
		departement = departementRepository.saveAndFlush(departement);

		Location first = new Location();
		first.setCheckpointCode("CP-" + UUID.randomUUID());
		first.setName("Parking");
		first.setDepartement(departement);
		locationRepository.saveAndFlush(first);

		Departement otherDepartement = new Departement();
		otherDepartement.setNom("Checkpoint test " + UUID.randomUUID());
		otherDepartement.setLieu("Test");
		otherDepartement = departementRepository.saveAndFlush(otherDepartement);

		Location sameNameInOtherDepartment = new Location();
		sameNameInOtherDepartment.setCheckpointCode("CP-" + UUID.randomUUID());
		sameNameInOtherDepartment.setName("parking");
		sameNameInOtherDepartment.setDepartement(otherDepartement);
		locationRepository.saveAndFlush(sameNameInOtherDepartment);

		Location duplicate = new Location();
		duplicate.setCheckpointCode("CP-" + UUID.randomUUID());
		duplicate.setName(" parking ");
		duplicate.setDepartement(departement);

		assertThrows(
				DataIntegrityViolationException.class,
				() -> locationRepository.saveAndFlush(duplicate));
	}

	@Test
	@Transactional
	void checkpointCanBeAssociatedWithADevice() {
		Departement departement = new Departement();
		departement.setNom("Checkpoint test " + UUID.randomUUID());
		departement.setLieu("Test");
		departement = departementRepository.saveAndFlush(departement);

		Devices device = new Devices();
		device.setDeviceCode("CP-DEVICE-" + UUID.randomUUID());
		device.setKeyHash("1".repeat(64));
		device.setIsActive(true);
		device = devicesRepository.saveAndFlush(device);

		Location location = new Location();
		location.setCheckpointCode("CP-" + UUID.randomUUID());
		location.setName("Entrée");
		location.setDepartement(departement);
		location.setDevice(device);
		location = locationRepository.saveAndFlush(location);

		Location storedLocation = locationRepository.findById(location.getId()).orElseThrow();

		assertEquals(device.getId(), storedLocation.getDevice().getId());
		assertEquals(departement.getId(), storedLocation.getDepartement().getId());
	}

	@Test
	@Transactional
	void aDeviceCannotBeAssignedToMultipleCheckpoints() {
		Departement departement = new Departement();
		departement.setNom("Checkpoint test " + UUID.randomUUID());
		departement.setLieu("Test");
		departement = departementRepository.saveAndFlush(departement);

		Devices device = new Devices();
		device.setDeviceCode("CP-DEVICE-" + UUID.randomUUID());
		device.setKeyHash("1".repeat(64));
		device.setIsActive(false);
		device = devicesRepository.saveAndFlush(device);

		Location first = new Location();
		first.setCheckpointCode("CP-" + UUID.randomUUID());
		first.setName("Entrée A");
		first.setDepartement(departement);
		first.setDevice(device);
		locationRepository.saveAndFlush(first);

		Location second = new Location();
		second.setCheckpointCode("CP-" + UUID.randomUUID());
		second.setName("Entrée B");
		second.setDepartement(departement);
		second.setDevice(device);

		assertThrows(
				DataIntegrityViolationException.class,
				() -> locationRepository.saveAndFlush(second));
	}

}
