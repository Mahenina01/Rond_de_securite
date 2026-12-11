package com.fortico.ronde_security.repo;

import com.fortico.ronde_security.model.Location;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import java.util.Optional;
import java.util.List;

public interface LocationRepository extends JpaRepository<Location, Long> {

    @EntityGraph(attributePaths = {"device", "departement"})
    @Query("select location from Location location")
    List<Location> findAllWithDeviceAndDepartement();

    @EntityGraph(attributePaths = {"device", "device.agent"})
    Optional<Location> findByCheckpointCode(String checkpointCode);

    boolean existsByCheckpointCode(
            String checkpointCode);

    boolean existsByCheckpointCodeAndIdNot(
            String checkpointCode,
            Long id);

    List<Location> findByNameContainingIgnoreCase(String name);

    List<Location> findByDevice_Id(Long deviceId);

    boolean existsByDevice_Id(Long deviceId);

    boolean existsByDevice_IdAndIdNot(Long deviceId, Long id);

    List<Location> findByDepartement_Id(Long departementId);

}
