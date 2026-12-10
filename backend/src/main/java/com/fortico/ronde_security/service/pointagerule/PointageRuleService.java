package com.fortico.ronde_security.service.pointagerule;

import java.util.List;

import com.fortico.ronde_security.dtos.pointagerule.PointageRuleRequest;
import com.fortico.ronde_security.dtos.pointagerule.PointageRuleResponse;

public interface PointageRuleService {
    List<PointageRuleResponse> getAll();

    PointageRuleResponse getById(Long id);

    PointageRuleResponse create(PointageRuleRequest request);

    PointageRuleResponse update(Long id, PointageRuleRequest request);

    PointageRuleResponse updateStatus(Long id, boolean active);

    void delete(Long id);
}
