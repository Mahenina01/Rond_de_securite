package com.fortico.ronde_security.model;

import java.time.Instant;

import com.fortico.ronde_security.enums.AlertStatus;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "alert_history", indexes = {
        @Index(name = "ix_alert_history_alert_id", columnList = "alert_id")
})
@Getter
@Setter
@NoArgsConstructor
public class AlertHistory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Keep audit entries when legacy cleanup removes the associated alert row.
    @Column(name = "alert_id", nullable = false, updatable = false)
    private Long alertId;

    @Enumerated(EnumType.STRING)
    @Column(name = "previous_status", length = 30)
    private AlertStatus previousStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_status", nullable = false, length = 30)
    private AlertStatus newStatus;

    @Column(name = "comment", columnDefinition = "TEXT")
    private String comment;

    @Column(name = "changed_by", length = 150)
    private String changedBy;

    @Column(name = "changed_at", nullable = false, updatable = false)
    private Instant changedAt;

    @PrePersist
    void setChangedAt() {
        if (changedAt == null) {
            changedAt = Instant.now();
        }
    }
}
