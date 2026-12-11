package com.fortico.ronde_security.model;

import java.time.Instant;

import com.fortico.ronde_security.enums.AlertStatus;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "alerts", uniqueConstraints = {
    @UniqueConstraint(name = "uk_alerts_deduplication_key", columnNames = "deduplication_key")
})
@Data
@NoArgsConstructor
@AllArgsConstructor
public class Alerts {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "message", nullable = false, columnDefinition = "TEXT")
  private String message;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "location_id", referencedColumnName = "id", nullable = false)
  private Location locationId;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 30)
  private AlertStatus status;

  @Column(name = "received_at", nullable = false, updatable = false)
  private Instant receivedAt;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "pointage_rule_id", foreignKey = @ForeignKey(name = "fk_alerts_pointage_rule"))
  private PointageRule pointageRule;

  @Column(name = "department_id")
  private Long departmentId;

  @Column(name = "department_name", length = 150)
  private String departmentName;

  @Column(name = "expected_count")
  private Integer expectedCount;

  @Column(name = "actual_count")
  private Integer actualCount;

  @Column(name = "missing_count")
  private Integer missingCount;

  @Column(name = "period_start")
  private Instant periodStart;

  @Column(name = "period_end")
  private Instant periodEnd;

  @Column(name = "source", length = 40)
  private String source;

  @Column(name = "deduplication_key", length = 255)
  private String deduplicationKey;

  @PrePersist
  protected void onCreate() {
    if (receivedAt == null) {
      receivedAt = Instant.now();
    }
  }
}