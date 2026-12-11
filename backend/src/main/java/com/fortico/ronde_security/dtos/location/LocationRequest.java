package com.fortico.ronde_security.dtos.location;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record LocationRequest(

    @NotBlank(message = "Le code du point de contrôle est obligatoire") @Size(max = 50) String checkpointCode,

    @NotBlank(message = "Le nom de l'emplacement est obligatoire") @Size(max = 100) String name,

    @NotNull(message = "L'appareil est obligatoire") @Positive Long deviceId,

    @NotNull(message = "Le département est obligatoire") @Positive Long departmentId

) {
}