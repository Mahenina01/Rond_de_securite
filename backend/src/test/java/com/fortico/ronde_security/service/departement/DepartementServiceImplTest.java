package com.fortico.ronde_security.service.departement;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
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

import com.fortico.ronde_security.model.Departement;
import com.fortico.ronde_security.model.Location;
import com.fortico.ronde_security.repo.DepartementRepository;
import com.fortico.ronde_security.repo.LocationRepository;

@ExtendWith(MockitoExtension.class)
class DepartementServiceImplTest {
    @Mock
    private DepartementRepository departementRepository;

    @Mock
    private LocationRepository locationRepository;

    @InjectMocks
    private DepartementServiceImpl departementService;

    @Test
    void deletingDepartmentDetachesLocationsWithoutDeletingThem() {
        Departement departement = new Departement();
        departement.setId(5L);

        Location location = new Location();
        location.setId(12L);
        location.setDepartement(departement);

        when(departementRepository.findById(5L)).thenReturn(Optional.of(departement));
        when(locationRepository.findByDepartement_Id(5L)).thenReturn(List.of(location));

        departementService.delete(5L);

        assertNull(location.getDepartement());
        verify(locationRepository).saveAllAndFlush(List.of(location));
        verify(departementRepository).delete(departement);
    }

    @Test
    void addingExistingLocationMovesItIntoTheSelectedDepartment() {
        Departement source = new Departement();
        source.setId(2L);
        Departement target = new Departement();
        target.setId(5L);

        Location location = new Location();
        location.setId(12L);
        location.setCheckpointCode("CP-12");
        location.setName("Entrée");
        location.setDepartement(source);

        when(departementRepository.findById(5L)).thenReturn(Optional.of(target));
        when(locationRepository.findByDepartement_Id(5L))
                .thenReturn(List.of(), List.of(), List.of(location));
        when(locationRepository.findAllById(any())).thenReturn(List.of(location));

        var result = departementService.addLocations(5L, List.of(12L));

        assertEquals(5L, location.getDepartement().getId());
        assertNotNull(target.getUpdatedAt());
        assertEquals(1, result.locationCount());
        assertEquals(12L, result.locations().getFirst().id());
        verify(locationRepository).saveAll(any());
    }
}
