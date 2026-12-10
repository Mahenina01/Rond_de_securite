package com.fortico.ronde_security.repo;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.fortico.ronde_security.model.AlertHistory;

public interface AlertHistoryRepository extends JpaRepository<AlertHistory, Long> {
    List<AlertHistory> findByAlertIdOrderByChangedAtAsc(Long alertId);
}
