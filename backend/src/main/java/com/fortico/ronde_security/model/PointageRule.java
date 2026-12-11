package com.fortico.ronde_security.model;

import java.time.Instant;

import com.fortico.ronde_security.enums.PointageMode;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "pointage_rule")
@Getter
@Setter
@NoArgsConstructor
public class PointageRule {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "location_id", nullable = false)
    private Location location;

    @Column(name = "required_count", nullable = false)
    private Integer requiredCount;

    @Column(name = "period_minutes", nullable = false)
    private Integer periodMinutes;

    @Enumerated(EnumType.STRING)
    @Column(name = "mode", nullable = false, length = 20)
    private PointageMode mode;

    @Column(name = "tolerance_minutes", nullable = false)
    private Integer toleranceMinutes;

    @Column(name = "is_active", nullable = false)
    private Boolean active = true;

    @Column(name = "monitoring_started_at", nullable = false)
    private Instant monitoringStartedAt;

    @Column(name = "last_evaluated_at", nullable = false)
    private Instant lastEvaluatedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void setCreationTimestamps() {
        Instant now = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MILLIS);
        createdAt = now;
        updatedAt = now;
        if (monitoringStartedAt == null) {
            monitoringStartedAt = now;
        }
        if (lastEvaluatedAt == null) {
            lastEvaluatedAt = monitoringStartedAt;
        }
        if (active == null) {
            active = true;
        }
    }

    @PreUpdate
    void setUpdatedTimestamp() {
        updatedAt = Instant.now();
    }
}
