package com.fortico.ronde_security.service.departement;

import java.util.List;

import com.fortico.ronde_security.dtos.departement.DepartementDetailsResponse;
import com.fortico.ronde_security.dtos.departement.DepartementRequest;
import com.fortico.ronde_security.dtos.departement.DepartementResponse;

public interface DepartementService {
    List<DepartementResponse> getAll();

    DepartementDetailsResponse getById(Long id);

    DepartementDetailsResponse create(DepartementRequest request);

    DepartementDetailsResponse update(Long id, DepartementRequest request);

    DepartementResponse changeStatus(Long id, boolean active);

    void delete(Long id);

    DepartementDetailsResponse addLocations(Long id, List<Long> locationIds);

    DepartementDetailsResponse removeLocation(Long id, Long locationId);
}
