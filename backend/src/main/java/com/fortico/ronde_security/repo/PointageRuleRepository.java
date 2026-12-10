package com.fortico.ronde_security.repo;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import com.fortico.ronde_security.model.PointageRule;

import jakarta.persistence.LockModeType;

public interface PointageRuleRepository extends JpaRepository<PointageRule, Long> {
    List<PointageRule> findAllByOrderByIdDesc();

    Optional<PointageRule> findByLocation_Id(Long locationId);

    boolean existsByLocation_Id(Long locationId);

    boolean existsByLocation_IdAndIdNot(Long locationId, Long id);

    void deleteByLocation_Id(Long locationId);

    void deleteByLocation_Agent_Id(Long agentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select rule from PointageRule rule where rule.active = true")
    List<PointageRule> findActiveForUpdate();
}
