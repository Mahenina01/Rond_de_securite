package com.fortico.ronde_security.repo;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import com.fortico.ronde_security.enums.AlertStatus;
import com.fortico.ronde_security.model.Alerts;

public interface AlertsRepository
                extends JpaRepository<Alerts, Long>,
                JpaSpecificationExecutor<Alerts> {

        List<Alerts> findAllByOrderByReceivedAtDesc();

        List<Alerts> findByStatusOrderByReceivedAtDesc(
                        AlertStatus status);

        List<Alerts> findByLocationId_IdOrderByReceivedAtDesc(
                        Long locationId);

        List<Alerts> findByLocationId_Device_Agent_IdOrderByReceivedAtDesc(
                        Long agentId);

        void deleteByLocationId_Device_Agent_Id(Long agentId);

        boolean existsByLocationId_Id(Long locationId);

        long countByStatus(AlertStatus status);

        List<Alerts> findTop10ByOrderByReceivedAtDesc();

        List<Alerts> findByStatusInOrderByReceivedAtDesc(
                        List<AlertStatus> statuses);

        boolean existsByDeduplicationKey(String deduplicationKey);

        Optional<Alerts> findByDeduplicationKey(String deduplicationKey);

        @org.springframework.data.jpa.repository.Modifying
        @org.springframework.data.jpa.repository.Query(
                "update Alerts alert set alert.pointageRule = null where alert.pointageRule.id = :ruleId")
        void clearPointageRuleReference(@org.springframework.data.repository.query.Param("ruleId") Long ruleId);

        List<Alerts> findByReceivedAtBetweenOrderByReceivedAtDesc(
                        Instant from,
                        Instant to);
}