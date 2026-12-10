package com.fortico.ronde_security.repo;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import com.fortico.ronde_security.dtos.departement.DepartementResponse;
import com.fortico.ronde_security.model.Departement;

public interface DepartementRepository extends JpaRepository<Departement, Long> {
    @Query("""
            select new com.fortico.ronde_security.dtos.departement.DepartementResponse(
                d.id, d.nom, d.description, d.lieu, d.isActive,
                d.createdAt, d.updatedAt, count(l.id)
            )
            from Departement d
            left join d.locations l
            group by d.id, d.nom, d.description, d.lieu, d.isActive, d.createdAt, d.updatedAt
            order by d.nom
            """)
    List<DepartementResponse> findAllWithLocationCount();
}
